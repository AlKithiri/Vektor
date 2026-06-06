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

// The globe is by far the heaviest dependency, so it is split into its own lazy
// chunk and loaded only after the main dashboard shell has mounted.
const Globe = lazy(() => import("react-globe.gl"));

// Domain model types keep RSS-derived data explicit after it has been normalized.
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
  label?: string;
  aliases?: string[];
  lat: number;
  lng: number;
};

type CountryLabel = {
  country: Country;
  count: number;
};

type GlobePov = {
  lat: number;
  lng: number;
  altitude: number;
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

type MaterialWithTextureSlots = {
  dispose?: () => void;
  map?: { dispose?: () => void };
  bumpMap?: { dispose?: () => void };
  normalMap?: { dispose?: () => void };
  roughnessMap?: { dispose?: () => void };
  metalnessMap?: { dispose?: () => void };
  emissiveMap?: { dispose?: () => void };
  alphaMap?: { dispose?: () => void };
  envMap?: { dispose?: () => void };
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

// Public RSS sources are fetched in the browser through rss2json; no database or server API is used.
const RSS_SOURCES: { name: SourceName; url: string }[] = [
  { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews" },
  { name: "Bleeping Computer", url: "https://www.bleepingcomputer.com/feed/" },
  { name: "Krebs on Security", url: "https://krebsonsecurity.com/feed/" },
  { name: "CISA Alerts", url: "https://www.cisa.gov/cybersecurity-advisories/all.xml" },
];

// Country names and aliases drive marker placement. Aliases include agencies,
// capitals, actor names, and common geopolitical shorthand seen in cyber news.
const COUNTRIES: Country[] = [
  { name: "United States", label: "USA", aliases: ["USA", "U.S.", "US", "America", "American", "Washington", "Pentagon", "White House", "FBI", "NSA", "CISA", "DHS", "Federal", "Congress", "Capitol Hill", "Treasury", "DoD", "Department of Defense"], lat: 38, lng: -97 },
  { name: "Canada", aliases: ["Canadian", "Ottawa", "Toronto", "RCMP", "CSE", "CSIS"], lat: 56.13, lng: -106.35 },
  { name: "Mexico", aliases: ["Mexican", "Mexico City", "CDMX"], lat: 23.63, lng: -102.55 },
  { name: "Brazil", aliases: ["Brazilian", "Brasilia", "Sao Paulo", "Rio de Janeiro"], lat: -14.24, lng: -51.93 },
  { name: "Argentina", aliases: ["Argentine", "Argentinian", "Buenos Aires"], lat: -38.42, lng: -63.62 },
  { name: "United Kingdom", label: "UK", aliases: ["UK", "U.K.", "Britain", "British", "England", "English", "London", "GCHQ", "NCSC", "NHS", "MI5", "MI6"], lat: 55.38, lng: -3.44 },
  { name: "Ireland", aliases: ["Irish", "Dublin"], lat: 53.41, lng: -8.24 },
  { name: "France", aliases: ["French", "Paris", "ANSSI", "Macron"], lat: 46.23, lng: 2.21 },
  { name: "Germany", aliases: ["German", "Berlin", "BSI", "Bundestag", "Bavaria"], lat: 51.17, lng: 10.45 },
  { name: "Spain", aliases: ["Spanish", "Madrid", "Barcelona"], lat: 40.46, lng: -3.75 },
  { name: "Italy", aliases: ["Italian", "Rome", "Milan"], lat: 41.87, lng: 12.57 },
  { name: "Netherlands", aliases: ["Dutch", "Amsterdam", "The Hague", "AIVD"], lat: 52.13, lng: 5.29 },
  { name: "Belgium", aliases: ["Belgian", "Brussels", "NATO", "European Commission", "EU", "European Union", "Europol", "ENISA", "Europe", "European"], lat: 50.5, lng: 4.47 },
  { name: "Switzerland", aliases: ["Swiss", "Zurich", "Geneva", "Bern"], lat: 46.82, lng: 8.23 },
  { name: "Sweden", aliases: ["Swedish", "Stockholm"], lat: 60.13, lng: 18.64 },
  { name: "Norway", aliases: ["Norwegian", "Oslo"], lat: 60.47, lng: 8.47 },
  { name: "Ukraine", aliases: ["Ukrainian", "Kyiv", "Kiev", "Zelensky", "CERT-UA"], lat: 48.38, lng: 31.17 },
  { name: "Russia", aliases: ["Russian", "Moscow", "Kremlin", "FSB", "GRU", "APT28", "Fancy Bear", "Cozy Bear", "Sandworm", "Nobelium", "Turla"], lat: 61.52, lng: 105.32 },
  { name: "Turkey", aliases: ["Turkish", "Ankara", "Istanbul"], lat: 38.96, lng: 35.24 },
  { name: "Israel", aliases: ["Israeli", "IDF", "Mossad", "Tel Aviv", "Jerusalem"], lat: 31.05, lng: 34.85 },
  { name: "Saudi Arabia", aliases: ["Saudi", "Riyadh", "Aramco"], lat: 23.89, lng: 45.08 },
  { name: "United Arab Emirates", label: "UAE", aliases: ["UAE", "Emirati", "Dubai", "Abu Dhabi"], lat: 23.42, lng: 53.85 },
  { name: "Iran", aliases: ["Iranian", "Tehran", "IRGC", "APT33", "APT34", "Charming Kitten", "MuddyWater"], lat: 32.43, lng: 53.69 },
  { name: "India", aliases: ["Indian", "New Delhi", "Mumbai", "CERT-In", "Bengaluru", "Bangalore"], lat: 20.59, lng: 78.96 },
  { name: "Pakistan", aliases: ["Pakistani", "Islamabad", "Karachi"], lat: 30.38, lng: 69.35 },
  { name: "China", aliases: ["Chinese", "PRC", "PLA", "Beijing", "Shanghai", "Hong Kong", "APT41", "Volt Typhoon", "Salt Typhoon", "Flax Typhoon", "Mustang Panda"], lat: 35.86, lng: 104.2 },
  { name: "Japan", aliases: ["Japanese", "Tokyo", "Osaka", "JPCERT"], lat: 36.2, lng: 138.25 },
  { name: "South Korea", aliases: ["Korea", "Korean", "Seoul"], lat: 35.91, lng: 127.77 },
  { name: "North Korea", aliases: ["DPRK", "Pyongyang", "Lazarus", "Lazarus Group", "Kimsuky", "Andariel", "North Korean"], lat: 40.34, lng: 127.51 },
  { name: "Singapore", aliases: ["Singaporean"], lat: 1.35, lng: 103.82 },
  { name: "Indonesia", aliases: ["Indonesian", "Jakarta"], lat: -0.79, lng: 113.92 },
  { name: "Philippines", aliases: ["Philippine", "Filipino", "Manila"], lat: 12.88, lng: 121.77 },
  { name: "Thailand", aliases: ["Thai", "Bangkok"], lat: 15.87, lng: 100.99 },
  { name: "Vietnam", aliases: ["Vietnamese", "Hanoi", "Ho Chi Minh", "OceanLotus"], lat: 14.06, lng: 108.28 },
  { name: "Australia", aliases: ["Australian", "Canberra", "Sydney", "Melbourne", "ASD", "ACSC"], lat: -25.27, lng: 133.78 },
  { name: "New Zealand", aliases: ["Kiwi", "Wellington", "Auckland", "GCSB"], lat: -40.9, lng: 174.89 },
  { name: "South Africa", aliases: ["South African", "Pretoria", "Johannesburg", "Cape Town"], lat: -30.56, lng: 22.94 },
  { name: "Nigeria", aliases: ["Nigerian", "Abuja", "Lagos"], lat: 9.08, lng: 8.68 },
  { name: "Kenya", aliases: ["Kenyan", "Nairobi"], lat: -0.02, lng: 37.91 },
  { name: "Egypt", aliases: ["Egyptian", "Cairo"], lat: 26.82, lng: 30.8 },
];

const severityColors: Record<Severity, string> = {
  CRITICAL: "#7c3aed",
  HIGH: "#dc2626",
  MEDIUM: "#d97706",
  LOW: "#6b7280",
};

// Stat cards use different top-border accents so the bar feels less templated.
const statAccents = ["#06b6d4", "#dc2626", "#22c55e", "#3b82f6"];

// Sidebar navigation doubles as a content filter; each item maps to sectionMatches().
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
const severityFilters: (Severity | "All")[] = ["All", ...severityOrder];
const countedNavIds: NavId[] = ["incidents", "intel", "actors", "malware", "vulnerabilities", "reports"];

// Runtime caps keep the local dev experience lighter when many incidents arrive.
const MAX_ACTIVE_ARCS = 20;
const ARC_ROTATION_INTERVAL_MS = 10_000;
const VIRTUAL_FEED_THRESHOLD = 50;
const FEED_CARD_ESTIMATE_PX = 188;
const FEED_VIRTUAL_BUFFER = 6;

/**
 * Removes HTML and common entities from RSS fields so descriptions, titles, and
 * keyword scans operate on readable plain text instead of feed markup.
 */
const stripHtml = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Escapes text before injecting it into the globe tooltip HTML string.
 * react-globe.gl expects label markup, so user-facing feed values need escaping.
 */
const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

/**
 * Assigns a severity label using simple deterministic keyword rules.
 * The categories are intentionally transparent because the feeds are public RSS,
 * not a scored threat-intelligence API.
 */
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

/**
 * Finds the first country or alias mention in a combined article text blob.
 * When multiple countries appear, the earliest clear mention wins so the marker
 * follows the article's primary subject rather than a later comparison.
 */
function detectCountry(text: string) {
  const content = text.toLowerCase();
  const matches = COUNTRIES.flatMap((country) => {
    const names = [country.name, ...(country.aliases ?? [])];
    return names
      .map((name) => {
        const pattern = new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
        const match = pattern.exec(content);
        return match ? { country, index: match.index } : null;
      })
      .filter(Boolean) as { country: Country; index: number }[];
  });

  return matches.sort((a, b) => a.index - b.index)[0]?.country;
}

/**
 * Produces a compact incident category for feed metadata and detail panels.
 * This is separate from severity because category describes the attack type,
 * while severity describes impact/urgency.
 */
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

/**
 * Normalizes RSS category tokens into human-readable labels when the feed
 * provides useful taxonomy metadata.
 */
function toTitleCase(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Extracts the first meaningful category-like value from rss2json item fields.
 * Feeds use inconsistent names, so category, categories, and tags are all checked.
 */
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

/**
 * Creates a stable fake IP-style identifier from an article seed.
 * It gives the UI a SOC-console feel without pretending to expose real IP data.
 */
function makeIpId(seed: string) {
  let hash = 0;
  for (const character of seed) hash = (hash << 5) - hash + character.charCodeAt(0);
  const octets = [10, 0, 0, 0].map((base, index) => Math.abs(hash >> (index * 6)) % 223 || base);
  return `${octets[0]}.${octets[1]}.${octets[2]}.${octets[3]}`;
}

/**
 * Converts one raw rss2json item into the internal Incident shape used by the UI.
 * This is where title/description cleanup, severity, country detection, category,
 * and deterministic IDs are attached.
 */
function normalizeItem(item: RssItem, source: SourceName): Incident | null {
  if (!item.title) return null;
  const title = stripHtml(item.title);
  const description = stripHtml(item.description || item.content || "Incident details are being correlated by open-source intelligence feeds.");
  const publishedAt = item.pubDate ? new Date(item.pubDate) : new Date();
  const category = getRssCategory(item) ?? getCategory(`${title} ${description}`);
  const text = `${title} ${description} ${category} ${source}`;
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
    category,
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

/**
 * Formats relative timestamps for dense feed cards where full dates would add noise.
 */
function formatTime(date: Date) {
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Formats a full timestamp for the detail panel where exact publication time matters.
 */
function formatPublishedTime(date: Date) {
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Creates arc connections between mapped incidents on the globe.
 * The caller decides how many arcs are actively animated so this can return all
 * available candidates without forcing the GPU to render every one.
 */
function buildArcs(markers: Incident[]): ArcDatum[] {
  if (markers.length < 2) return [];
  return markers.map((incident, index) => {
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

/**
 * Returns a fixed-size rotating window from an array.
 * Used for arcs so long incident lists animate in batches instead of all at once.
 */
function getRotatingSlice<T>(items: T[], startIndex: number, count: number) {
  if (items.length <= count) return items;
  return Array.from({ length: count }, (_, offset) => items[(startIndex + offset) % items.length]);
}

/**
 * Disposes a Three.js material and any common texture slots it owns.
 * The globe library creates WebGL resources outside React's normal lifecycle.
 */
function disposeMaterial(material: MaterialWithTextureSlots) {
  material.map?.dispose?.();
  material.bumpMap?.dispose?.();
  material.normalMap?.dispose?.();
  material.roughnessMap?.dispose?.();
  material.metalnessMap?.dispose?.();
  material.emissiveMap?.dispose?.();
  material.alphaMap?.dispose?.();
  material.envMap?.dispose?.();
  material.dispose?.();
}

/**
 * Walks the globe scene and releases geometries, materials, textures, and renderer
 * resources when the component unmounts.
 */
function disposeGlobeResources(globe: any) {
  const scene = globe?.scene?.();
  scene?.traverse?.((object: any) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) {
      object.material.forEach(disposeMaterial);
    } else if (object.material) {
      disposeMaterial(object.material);
    }
  });

  globe?.renderer?.()?.dispose?.();
}

/**
 * Calculates great-circle angular distance between the current camera focus and
 * a country marker. Labels use this to avoid showing far-side countries.
 */
function angularDistance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const deltaLat = toRad(b.lat - a.lat);
  const deltaLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * (180 / Math.PI);
}

/**
 * Builds the small HTML label that floats above mapped countries.
 * react-globe.gl expects a DOM node for htmlElement layers.
 */
function countryLabelElement(label: CountryLabel) {
  const element = document.createElement("div");
  element.textContent = `${label.country.label ?? label.country.name} (${label.count})`;
  element.style.cssText = [
    "pointer-events:none",
    "transform:translate(-50%, -140%)",
    "font-family:ui-monospace,SFMono-Regular,Menlo,monospace",
    "font-size:10px",
    "letter-spacing:.08em",
    "color:#67e8f9",
    "white-space:nowrap",
    "text-shadow:0 0 10px rgba(6,182,212,.75),0 1px 2px rgba(0,0,0,.85)",
    "background:rgba(10,10,15,.62)",
    "border:1px solid rgba(6,182,212,.22)",
    "border-radius:999px",
    "padding:2px 6px",
  ].join(";");
  return element;
}

/**
 * Tracks browser viewport dimensions so the globe can be sized without layout
 * thrashing or hard-coded desktop assumptions.
 */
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

/**
 * Combines searchable incident fields for section filtering.
 */
function textForIncident(incident: Incident) {
  return `${incident.title} ${incident.description} ${incident.category} ${incident.source}`.toLowerCase();
}

/**
 * Maps sidebar sections to incident predicates.
 * These are intentionally heuristic because RSS feeds do not share a strict schema.
 */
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

/**
 * Generates escaped HTML for react-globe.gl point hover labels.
 */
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

/**
 * Fetches all configured RSS sources, normalizes their items, and deduplicates by title.
 * An AbortSignal is accepted so unmounts and overlapping refreshes do not leave
 * network requests running in the background.
 */
async function fetchIncidentBatch(signal?: AbortSignal): Promise<FeedBatch> {
  const feeds = await Promise.all(
    RSS_SOURCES.map(async (source) => {
      const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`;
      try {
        const response = await fetch(endpoint, { signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as RssResponse;
        const items = (data.items ?? []).map((item) => normalizeItem(item, source.name)).filter(Boolean) as Incident[];
        return {
          status: { source: source.name, state: "online", count: items.length } satisfies SourceStatus,
          items,
        };
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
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

/**
 * Inline Vektor mark used instead of an external logo asset.
 * The sharp SVG beams echo vector/signal geometry and keep branding lightweight.
 */
function VektorLogo() {
  return (
    <svg aria-hidden="true" className="size-full drop-shadow-[0_0_10px_rgba(6,182,212,0.72)]" viewBox="0 0 44 44">
      <defs>
        <linearGradient id="vektor-beam-left" x1="10" x2="22" y1="7" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b82f6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
        <linearGradient id="vektor-beam-right" x1="34" x2="22" y1="7" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b82f6" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <path d="M8 7L22 34" fill="none" stroke="url(#vektor-beam-left)" strokeLinecap="square" strokeWidth="4.5" />
      <path d="M36 7L22 34" fill="none" stroke="url(#vektor-beam-right)" strokeLinecap="square" strokeWidth="4.5" />
      <path d="M13 7H8V12" fill="none" stroke="#06b6d4" strokeOpacity="0.7" strokeWidth="1.5" />
      <path d="M31 7H36V12" fill="none" stroke="#06b6d4" strokeOpacity="0.7" strokeWidth="1.5" />
      <circle cx="22" cy="35" fill="#06b6d4" r="3.2" />
      <circle cx="22" cy="35" fill="none" r="6.4" stroke="#3b82f6" strokeOpacity="0.35" strokeWidth="1.2" />
    </svg>
  );
}

/**
 * Main dashboard component.
 * Coordinates feed fetching, filters, globe state, detail panel state, memory
 * cleanup, and responsive layout in one place because the UI is a single-screen app.
 */
function App() {
  // Refs hold imperative objects and pending async work that should not trigger renders.
  const globeRef = useRef<any>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const incidentsRef = useRef<Incident[]>([]);
  const refreshMessageTimeoutRef = useRef<number | null>(null);
  const focusScrollTimeoutRef = useRef<number | null>(null);
  const initialFetchAbortRef = useRef<AbortController | null>(null);
  const refreshFetchAbortRef = useRef<AbortController | null>(null);
  const viewport = useViewport();

  // User-facing state: fetched incidents, active filters, selected items, and source health.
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
  const [activeSeverity, setActiveSeverity] = useState<Severity | "All">("All");
  const [globePov, setGlobePov] = useState<GlobePov>({ lat: 24, lng: 18, altitude: 2.15 });
  const [pageVisible, setPageVisible] = useState(() => (typeof document === "undefined" ? true : !document.hidden));
  const [arcStartIndex, setArcStartIndex] = useState(0);
  const [feedScrollTop, setFeedScrollTop] = useState(0);
  const [feedViewportHeight, setFeedViewportHeight] = useState(0);
  const [sourceStatus, setSourceStatus] = useState<SourceStatus[]>(
    RSS_SOURCES.map((source) => ({ source: source.name, state: "loading", count: 0 })),
  );

  // Keeps refresh polling callbacks pointed at the newest incident list without
  // restarting the interval every time incidents change.
  useEffect(() => {
    incidentsRef.current = incidents;
  }, [incidents]);

  // Initial RSS sync. The abort controller prevents state updates after unmount
  // and keeps fetch work from surviving React StrictMode remounts in development.
  useEffect(() => {
    const abortController = new AbortController();
    initialFetchAbortRef.current = abortController;
    let mounted = true;

    async function loadFeeds() {
      setLoading(true);
      setUsingFallback(false);
      setSourceStatus(RSS_SOURCES.map((source) => ({ source: source.name, state: "loading", count: 0 })));

      try {
        const batch = await fetchIncidentBatch(abortController.signal);
        if (!mounted || abortController.signal.aborted) return;
        setSourceStatus(batch.statuses);
        setUsingFallback(batch.incidents.length === 0);
        setIncidents(batch.incidents.length ? batch.incidents : fallbackIncidents);
        setLastUpdatedAt(new Date());
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setUsingFallback(true);
          setIncidents(fallbackIncidents);
        }
      } finally {
        if (mounted && !abortController.signal.aborted) setLoading(false);
      }
    }

    loadFeeds();

    return () => {
      mounted = false;
      abortController.abort();
      initialFetchAbortRef.current = null;
    };
  }, []);

  // Periodic feed refresh. Each refresh cancels any previous in-flight refresh so
  // slow RSS proxy calls cannot pile up over time.
  useEffect(() => {
    const intervalId = window.setInterval(async () => {
      refreshFetchAbortRef.current?.abort();
      const abortController = new AbortController();
      refreshFetchAbortRef.current = abortController;

      try {
        const batch = await fetchIncidentBatch(abortController.signal);
        if (abortController.signal.aborted) return;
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
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSourceStatus((current) =>
            current.map((source) => ({ ...source, state: source.state === "loading" ? "error" : source.state })),
          );
        }
      } finally {
        if (refreshFetchAbortRef.current === abortController) refreshFetchAbortRef.current = null;
      }
    }, 300_000);

    return () => {
      window.clearInterval(intervalId);
      if (refreshMessageTimeoutRef.current) window.clearTimeout(refreshMessageTimeoutRef.current);
      refreshFetchAbortRef.current?.abort();
      refreshFetchAbortRef.current = null;
    };
  }, []);

  /**
   * Applies globe control defaults whenever the globe instance is ready.
   * Auto-rotation is tied to page visibility so hidden tabs stop spending GPU time.
   */
  const configureGlobe = () => {
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = pageVisible;
      controls.autoRotateSpeed = 0.45;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }
    const initialPov = { lat: 24, lng: 18, altitude: 2.15 };
    setGlobePov(initialPov);
    globeRef.current?.pointOfView(initialPov, 900);
  };

  useEffect(() => {
    configureGlobe();
  }, []);

  // Page Visibility API: pause globe movement and animated overlays while hidden.
  useEffect(() => {
    const handleVisibilityChange = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  // Keep existing globe controls synchronized when visibility changes after mount.
  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (controls) controls.autoRotate = pageVisible;
  }, [pageVisible]);

  // Rotate active arc batches only while visible. Hidden tabs render no animated arcs.
  useEffect(() => {
    if (!pageVisible) return;
    const intervalId = window.setInterval(() => {
      setArcStartIndex((current) => current + MAX_ACTIVE_ARCS);
    }, ARC_ROTATION_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [pageVisible]);

  // Explicitly release WebGL resources and pending scroll timers when React unmounts.
  useEffect(() => {
    return () => {
      if (focusScrollTimeoutRef.current) window.clearTimeout(focusScrollTimeoutRef.current);
      disposeGlobeResources(globeRef.current);
      globeRef.current = null;
    };
  }, []);

  // Derived view state applies filters in stages so each UI surface can reuse the
  // right intermediate result: source counts, nav counts, globe markers, and feed cards.
  const activeNav = navItems.find((item) => item.id === activeSection) ?? navItems[0];
  const sourceFiltered = useMemo(
    () => incidents.filter((incident) => activeSource === "All" || incident.source === activeSource),
    [activeSource, incidents],
  );
  const navCounts = useMemo(() => {
    const countBase = sourceFiltered.filter((incident) => activeSeverity === "All" || incident.severity === activeSeverity);
    return Object.fromEntries(countedNavIds.map((section) => [section, countBase.filter((incident) => sectionMatches(incident, section)).length])) as Partial<
      Record<NavId, number>
    >;
  }, [activeSeverity, sourceFiltered]);
  const sectionFiltered = useMemo(
    () => sourceFiltered.filter((incident) => sectionMatches(incident, activeSection)),
    [activeSection, sourceFiltered],
  );
  const filteredIncidents = useMemo(
    () => sectionFiltered.filter((incident) => activeSeverity === "All" || incident.severity === activeSeverity),
    [activeSeverity, sectionFiltered],
  );

  // Globe markers require a detected country; unmapped incidents remain feed-only.
  const markerIncidents = useMemo(() => filteredIncidents.filter((incident) => incident.country), [filteredIncidents]);

  // Country labels group active mapped incidents so the globe displays counts like "USA (12)".
  const countryLabels = useMemo(() => {
    const grouped = new Map<string, CountryLabel>();
    for (const incident of markerIncidents) {
      if (!incident.country) continue;
      const current = grouped.get(incident.country.name);
      grouped.set(incident.country.name, {
        country: incident.country,
        count: (current?.count ?? 0) + 1,
      });
    }
    return Array.from(grouped.values());
  }, [markerIncidents]);

  // Label clutter is controlled by camera position and zoom level, then capped to
  // the highest-signal nearby countries.
  const visibleCountryLabels = useMemo(() => {
    const maxDistance = globePov.altitude < 1.55 ? 58 : globePov.altitude < 2.05 ? 42 : 28;
    return countryLabels
      .map((label) => ({
        label,
        distance: angularDistance(globePov, label.country),
      }))
      .filter((item) => item.distance < maxDistance)
      .sort((a, b) => b.label.count - a.label.count || a.distance - b.distance)
      .slice(0, globePov.altitude < 1.55 ? 10 : 6)
      .map((item) => item.label);
  }, [countryLabels, globePov]);

  // Arc/ring datasets are intentionally bounded and hidden when the page is not visible.
  const arcs = useMemo(() => buildArcs(markerIncidents), [markerIncidents]);
  const activeArcs = useMemo(() => {
    if (!pageVisible || viewMode === "Heatmap") return [];
    const sourceArcs = viewMode === "Connections" ? arcs : arcs.slice(0, 6);
    return getRotatingSlice(sourceArcs, arcStartIndex % Math.max(sourceArcs.length, 1), Math.min(MAX_ACTIVE_ARCS, sourceArcs.length));
  }, [arcStartIndex, arcs, pageVisible, viewMode]);
  const activeRings = useMemo(
    () =>
      pageVisible && (viewMode === "Heatmap" || selectedIncidentId)
        ? markerIncidents.filter((incident) => viewMode === "Heatmap" || incident.id === selectedIncidentId)
        : [],
    [markerIncidents, pageVisible, selectedIncidentId, viewMode],
  );

  // Stats are calculated from real fetched data where possible; no fake deltas are shown.
  const affectedRegions = new Set(markerIncidents.map((incident) => incident.country?.name)).size;
  const todayCount = usingFallback
    ? 0
    : incidents.filter((incident) => new Date().toDateString() === incident.publishedAt.toDateString()).length;
  const failedSources = sourceStatus.filter((source) => source.state === "error");

  const stats = [
    { label: "Incidents Today", value: loading ? "--" : todayCount, icon: ShieldAlert },
    { label: "Active Threats", value: loading ? "--" : filteredIncidents.length, icon: Crosshair },
    { label: "Blocked Events", value: "14.8K", icon: LockKeyhole },
    { label: "Affected Regions", value: loading ? "--" : affectedRegions, icon: Globe2 },
  ];

  const globeWidth = Math.max(320, viewport.width > 1024 ? viewport.width - 684 : viewport.width);
  const globeHeight = viewport.width > 1024 ? Math.max(560, viewport.height - 142) : 560;

  // Feed virtualization activates only for long lists so normal small feeds keep
  // simple DOM behavior, while large feeds render a visible slice plus spacer rows.
  const virtualizeFeed = !loading && filteredIncidents.length > VIRTUAL_FEED_THRESHOLD;
  const feedVisibleRange = useMemo(() => {
    if (!virtualizeFeed) return { start: 0, end: filteredIncidents.length };
    const visibleHeight = feedViewportHeight || (viewport.width > 1024 ? Math.max(420, viewport.height - 190) : 520);
    const start = Math.max(0, Math.floor(feedScrollTop / FEED_CARD_ESTIMATE_PX) - FEED_VIRTUAL_BUFFER);
    const end = Math.min(
      filteredIncidents.length,
      Math.ceil((feedScrollTop + visibleHeight) / FEED_CARD_ESTIMATE_PX) + FEED_VIRTUAL_BUFFER,
    );
    return { start, end };
  }, [feedScrollTop, feedViewportHeight, filteredIncidents.length, virtualizeFeed, viewport.height, viewport.width]);
  const renderedFeedIncidents = virtualizeFeed
    ? filteredIncidents.slice(feedVisibleRange.start, feedVisibleRange.end)
    : filteredIncidents;
  const feedTopSpacer = virtualizeFeed ? feedVisibleRange.start * FEED_CARD_ESTIMATE_PX : 0;
  const feedBottomSpacer = virtualizeFeed ? Math.max(0, (filteredIncidents.length - feedVisibleRange.end) * FEED_CARD_ESTIMATE_PX) : 0;

  // Feed height feeds the virtualization math; resize handling keeps it accurate
  // across desktop/mobile layout switches.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const updateFeedHeight = () => setFeedViewportHeight(feed.clientHeight);
    updateFeedHeight();
    window.addEventListener("resize", updateFeedHeight);
    return () => window.removeEventListener("resize", updateFeedHeight);
  }, [detailIncident, viewport.width]);

  // Filter changes reset feed scroll so the user starts at the newest matching incident.
  useEffect(() => {
    setFeedScrollTop(0);
    if (feedRef.current) feedRef.current.scrollTop = 0;
  }, [activeSection, activeSeverity, activeSource]);

  /**
   * Selects an incident and, when mapped, moves the globe camera to its country.
   * For virtualized feeds, the list jumps near the card before scrollIntoView runs
   * so the target DOM node has a chance to mount.
   */
  const focusIncident = (incident: Incident, shouldScroll = true) => {
    setSelectedIncidentId(incident.id);
    if (incident.country) {
      const nextPov = { lat: incident.country.lat, lng: incident.country.lng, altitude: 1.35 };
      setGlobePov(nextPov);
      globeRef.current?.pointOfView(nextPov, 1000);
    }
    if (shouldScroll) {
      if (virtualizeFeed) {
        const incidentIndex = filteredIncidents.findIndex((item) => item.id === incident.id);
        if (incidentIndex >= 0 && feedRef.current) {
          const nextScrollTop = Math.max(0, incidentIndex * FEED_CARD_ESTIMATE_PX - FEED_CARD_ESTIMATE_PX);
          feedRef.current.scrollTop = nextScrollTop;
          setFeedScrollTop(nextScrollTop);
        }
      }
      if (focusScrollTimeoutRef.current) window.clearTimeout(focusScrollTimeoutRef.current);
      focusScrollTimeoutRef.current = window.setTimeout(() => {
        cardRefs.current[incident.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
        focusScrollTimeoutRef.current = null;
      }, 80);
    }
  };

  /**
   * Handles globe marker clicks and resets filters if the chosen marker would
   * otherwise be hidden from the feed.
   */
  const handleMarkerClick = (incident: object) => {
    const selected = incident as Incident;
    setDetailIncident(null);
    if (!filteredIncidents.some((item) => item.id === selected.id)) {
      setActiveSection("dashboard");
      setActiveSource("All");
      setActiveSeverity("All");
    }
    focusIncident(selected);
  };

  /**
   * Restores the broadest dashboard view and clears selected/detail state.
   */
  const resetFilters = () => {
    setActiveSection("dashboard");
    setActiveSource("All");
    setActiveSeverity("All");
    setSelectedIncidentId(null);
    setDetailIncident(null);
  };

  /**
   * Enforces single-select severity pills; clicking the active pill returns to All.
   */
  const selectSeverity = (severity: Severity | "All") => {
    setActiveSeverity((current) => (current === severity ? "All" : severity));
  };

  /**
   * Opens the detail rail while keeping globe selection synchronized.
   */
  const openIncidentDetail = (incident: Incident) => {
    focusIncident(incident, false);
    setDetailIncident(incident);
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#0a0a0f] text-slate-100">
      {/* Background layers add texture/glow independently from layout content. */}
      <div className="breach-bg-texture pointer-events-none fixed inset-0 opacity-70" />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_45%_40%,rgba(6,182,212,0.15),transparent_32%),linear-gradient(135deg,rgba(59,130,246,0.08),transparent_28%)]" />
      <div className="relative flex min-h-screen flex-col lg:flex-row">
        {/* Sidebar owns branding, section filters, source-derived counts, and system status. */}
        <aside className="z-30 border-b border-slate-800/80 bg-[#0d1117]/95 px-4 py-3 backdrop-blur lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 -rotate-[1.5deg] place-items-center rounded-md border border-cyan-400/40 bg-cyan-400/10 p-1 shadow-[0_0_18px_rgba(6,182,212,0.18),0_0_42px_rgba(6,182,212,0.11)]">
              <VektorLogo />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-black tracking-wide text-white">Vektor</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-cyan-300/80">Global Threat Intelligence</p>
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
                      ? "border-cyan-400/30 bg-cyan-400/10 font-bold text-cyan-200 shadow-[inset_3px_0_0_#06b6d4]"
                      : "border-transparent font-normal text-slate-400 shadow-[inset_0_0_0_#06b6d4] hover:border-slate-800 hover:bg-slate-900/80 hover:text-slate-100 hover:shadow-[inset_3px_0_0_rgba(6,182,212,0.55)]",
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
          {/* Top stats summarize the active incident view without fake comparison deltas. */}
          <div className="grid gap-3 border-b border-slate-800/80 bg-[#0a0a0f]/86 p-4 backdrop-blur sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat, index) => {
              const Icon = stat.icon;
              return (
                <div
                  className="rounded-md border border-slate-800 bg-[linear-gradient(180deg,rgba(23,27,34,0.96),rgba(17,19,24,0.9))] p-4"
                  key={stat.label}
                  style={{ borderTopColor: statAccents[index], borderTopWidth: 2 }}
                >
                  <div className={cn("flex gap-3 text-slate-400", index % 2 === 0 ? "items-center justify-between" : "items-start justify-between")}>
                    <span className="text-xs uppercase tracking-[0.14em]">{stat.label}</span>
                    <Icon className={cn("shrink-0 text-cyan-300", index === 0 ? "size-5" : index === 2 ? "size-4 translate-y-1" : "size-4")} />
                  </div>
                  <div className="mt-3">
                    <span className="font-mono text-3xl font-black text-white">{stat.value}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Globe workspace visualizes only incidents with detected countries. */}
          <div className="relative min-h-[560px] flex-1 overflow-hidden">
            {/* Status overlay explains the current section/filter context and feed health. */}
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
              {/* react-globe.gl renders Three.js globe layers: points, arcs, rings, and HTML labels. */}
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
                arcsData={activeArcs}
                arcColor="color"
                arcDashLength={0.42}
                arcDashGap={0.22}
                arcDashAnimateTime={pageVisible ? 2200 : 0}
                arcStroke={0.55}
                ringsData={activeRings}
                ringLat={(incident) => (incident as Incident).country!.lat}
                ringLng={(incident) => (incident as Incident).country!.lng}
                ringColor={(incident: object) => {
                  const item = incident as Incident;
                  return () => (item.id === selectedIncidentId ? "rgba(248,250,252,.72)" : `${severityColors[item.severity]}66`);
                }}
                ringMaxRadius={3.6}
                ringPropagationSpeed={1.7}
                ringRepeatPeriod={900}
                htmlElementsData={visibleCountryLabels}
                htmlLat={(label) => (label as CountryLabel).country.lat}
                htmlLng={(label) => (label as CountryLabel).country.lng}
                htmlAltitude={0.1}
                htmlElement={(label) => countryLabelElement(label as CountryLabel)}
                onGlobeReady={configureGlobe}
                onZoom={(pov) => setGlobePov(pov as GlobePov)}
                onPointClick={handleMarkerClick}
              />
            </Suspense>

            {/* Integration diagnostics appear only in the Integrations section. */}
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

            {/* Globe controls expose mode and camera operations without touching raw Three.js controls. */}
            <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-md border border-slate-800 bg-[#0d1117]/88 p-2 backdrop-blur">
              {["Globe", "Heatmap", "Connections"].map((mode) => (
                <Button active={viewMode === mode} key={mode} onClick={() => setViewMode(mode)} variant="toggle">
                  {mode === "Globe" && <Globe2 className="size-4" />}
                  {mode === "Heatmap" && <Layers className="size-4" />}
                  {mode === "Connections" && <Network className="size-4" />}
                  {mode}
                </Button>
              ))}
              <Button
                aria-label="Zoom in"
                className="w-10 px-0"
                onClick={() => {
                  const nextPov = { ...globePov, altitude: 1.35 };
                  setGlobePov(nextPov);
                  globeRef.current?.pointOfView(nextPov, 600);
                }}
                title="Zoom in"
                variant="icon"
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                aria-label="Zoom out"
                className="w-10 px-0"
                onClick={() => {
                  const nextPov = { ...globePov, altitude: 2.7 };
                  setGlobePov(nextPov);
                  globeRef.current?.pointOfView(nextPov, 600);
                }}
                title="Zoom out"
                variant="icon"
              >
                <Minus className="size-4" />
              </Button>
              <Button
                aria-label="Center globe"
                className="w-10 px-0"
                onClick={() => {
                  const nextPov = { lat: 24, lng: 18, altitude: 2.15 };
                  setGlobePov(nextPov);
                  globeRef.current?.pointOfView(nextPov, 700);
                }}
                title="Center globe"
                variant="icon"
              >
                <RotateCcw className="size-4" />
              </Button>
            </div>
            {/* Simple legend differentiates very recent points from older mapped activity. */}
            <div className="absolute bottom-5 right-5 z-10 hidden rounded-md border border-slate-800 bg-[#0d1117]/88 p-3 text-xs text-slate-300 backdrop-blur sm:block">
              <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#06b6d4]" />Live Attacks</div>
              <div className="mt-2 flex items-center gap-2"><span className="size-2 rounded-full bg-blue-500 shadow-[0_0_12px_#3b82f6]" />Recent Activity</div>
            </div>
          </div>
        </section>

        {/* Right rail switches between virtualized feed cards and a single incident detail view. */}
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
                {/* Detail panel expands one incident with exact metadata and the original article link. */}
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
                  <div className="mt-5 grid gap-3 rounded-md border border-slate-800 bg-[linear-gradient(180deg,rgba(23,27,34,0.96),rgba(17,19,24,0.92))] p-4 text-xs text-slate-400">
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
                  <section className="mt-5 rounded-md border border-slate-800 bg-[linear-gradient(180deg,rgba(23,27,34,0.96),rgba(17,19,24,0.92))] p-4">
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
                  {/* Feed header shows sync recency and offers a one-click reset for all filters. */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("live-dot-organic size-2 shrink-0 rounded-full shadow-[0_0_18px_currentColor]", loading ? "bg-cyan-400 text-cyan-400" : "bg-red-500 text-red-500")} />
                      <div className="min-w-0">
                        <h1 className="terminal-cursor truncate text-sm font-black uppercase tracking-[0.24em] text-white">Live Incident Feed</h1>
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
                  {/* Source filter is independent from severity and sidebar section filters. */}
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
                  {/* Severity pills are single-select; All is represented by activeSeverity === "All". */}
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {severityFilters.map((severity) => (
                      <button
                        className={cn(
                          "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          activeSeverity === severity
                            ? "border-cyan-300 bg-cyan-400 text-slate-950 shadow-[0_0_18px_rgba(6,182,212,0.28)]"
                            : "border-cyan-400/30 bg-slate-950/50 text-cyan-200 hover:border-cyan-300/70 hover:bg-cyan-400/10",
                        )}
                        key={severity}
                        onClick={() => {
                          selectSeverity(severity);
                          setDetailIncident(null);
                        }}
                        type="button"
                      >
                        {severity === "All" ? "All" : severity.charAt(0) + severity.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  className="h-auto max-h-[70vh] overflow-y-auto p-4 lg:h-[calc(100vh-190px)] lg:max-h-none"
                  onScroll={(event) => setFeedScrollTop(event.currentTarget.scrollTop)}
                  ref={feedRef}
                >
                  {/* Skeleton cards keep the feed rail stable while RSS sources synchronize. */}
                  {loading && (
                    <div className="grid gap-3">
                      {[0, 1, 2, 3].map((item) => (
                        <div className="h-36 animate-pulse rounded-md border border-slate-800 bg-[#111318]" key={item} />
                      ))}
                    </div>
                  )}

                  {/* Empty state appears after filters remove all available incidents. */}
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

                  {/* Virtual spacers preserve scroll height while only visible card rows are mounted. */}
                  {!loading &&
                    virtualizeFeed && <div aria-hidden="true" style={{ height: feedTopSpacer }} />}

                  {/* Feed cards are Framer Motion articles; long lists disable staggered delays for speed. */}
                  {!loading &&
                    renderedFeedIncidents.map((incident, index) => {
                      const absoluteIndex = virtualizeFeed ? feedVisibleRange.start + index : index;
                      const fresh = Date.now() - incident.publishedAt.getTime() < 3_600_000;
                      const selected = selectedIncidentId === incident.id;
                      return (
                        <motion.article
                          animate={{ opacity: 1, y: 0 }}
                          className={cn(
                            "relative mb-3 cursor-pointer overflow-hidden rounded-md border bg-[linear-gradient(180deg,rgba(24,27,34,0.96),rgba(17,19,24,0.98))] p-4 transition hover:border-cyan-400/40 hover:shadow-[0_0_28px_rgba(6,182,212,0.14)]",
                            selected ? "border-cyan-300 shadow-[0_0_32px_rgba(6,182,212,0.24)]" : "border-slate-800",
                          )}
                          initial={{ opacity: 0, y: 12 }}
                          key={incident.id}
                          onClick={() => openIncidentDetail(incident)}
                          ref={(node) => {
                            if (node) {
                              cardRefs.current[incident.id] = node;
                            } else {
                              delete cardRefs.current[incident.id];
                            }
                          }}
                          style={{
                            boxShadow:
                              incident.severity === "CRITICAL" || incident.severity === "HIGH"
                                ? `0 0 34px ${severityColors[incident.severity]}12`
                                : undefined,
                          }}
                          transition={{ delay: virtualizeFeed ? 0 : Math.min(absoluteIndex * 0.025, 0.35) }}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 w-1"
                            style={{ background: `linear-gradient(180deg, ${severityColors[incident.severity]}, transparent)` }}
                          />
                          <div className="flex items-start justify-between gap-3">
                            <Badge>{incident.source}</Badge>
                            <div className="flex shrink-0 gap-1.5">
                              {fresh && <Badge className="border-cyan-300/40 bg-cyan-400/10 text-cyan-200">New</Badge>}
                              <Badge className="text-white" style={{ backgroundColor: severityColors[incident.severity], borderColor: severityColors[incident.severity] }}>
                                {incident.severity}
                              </Badge>
                            </div>
                          </div>
                          <h2 className="mt-3 line-clamp-2 text-[15px] font-bold leading-5 text-slate-100">{incident.title}</h2>
                          <p className="mt-2 line-clamp-1 text-xs leading-5 text-slate-400">{incident.description}</p>
                          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 text-xs text-slate-600">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 truncate">
                                <CircleDot className="size-3 shrink-0 text-cyan-300" />
                                <span className="truncate">{incident.country?.name ?? "Unmapped"}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 truncate font-mono text-slate-600">
                                <DatabaseZap className="size-3 shrink-0 text-blue-400" />
                                <span>{incident.ipId}</span>
                                <span className="font-sans text-slate-600">/</span>
                                <span className="truncate font-sans">{incident.category}</span>
                              </div>
                            </div>
                            <time className="font-mono text-[11px] text-slate-600">{formatTime(incident.publishedAt)}</time>
                          </div>
                        </motion.article>
                      );
                    })}

                  {/* Bottom spacer completes the virtualized scroll range. */}
                  {!loading &&
                    virtualizeFeed && <div aria-hidden="true" style={{ height: feedBottomSpacer }} />}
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
