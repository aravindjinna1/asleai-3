export type HiringTrack = "product" | "consulting";

export type ReviewAccent = "violet" | "emerald" | "magenta" | "amber" | "coral";

export interface PlacementReview {
  id: string;
  name: string;
  initials: string;
  country: string;
  city: string;
  role: string;
  company: string;
  track: HiringTrack;
  trackLabel: string;
  accent: ReviewAccent;
  roundsCleared: string;
  workflowUsed: string;
  breakthrough: string;
  shortQuote: string;
  fullStory: string;
}

export const PLACEMENT_REVIEWS: readonly PlacementReview[] = [
  {
    id: "ethan-carter-google",
    name: "Ethan Carter",
    initials: "EC",
    country: "United States",
    city: "Mountain View, CA",
    role: "Senior Software Engineer",
    company: "Google",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "violet",
    roundsCleared: "3 Coding Loops · Distributed System Design · Googleyness & Leadership",
    workflowUsed: "16kHz Listen + System Design Preset + Teleprompter Anchors",
    breakthrough:
      "Structured write-ahead log replication and hotspot sharding trade-offs out loud without breaking eye contact.",
    shortQuote:
      "Keeping Quick Round AI on a secondary display let me outline multi-region sharding trade-offs calmly while staying locked on the whiteboard call.",
    fullStory:
      "During my senior backend loop, the toughest moment was pivoting mid-question from a single-cluster cache design to global multi-region failover. With Listen capturing the interviewer's follow-up in real time and System Design mode surfacing clean bolded anchors, I walked through quorum reads, bounded staleness, and failure recovery clearly while keeping natural eye contact throughout."
  },
  {
    id: "aarav-sharma-amazon",
    name: "Aarav Sharma",
    initials: "AS",
    country: "India",
    city: "Bengaluru, India",
    role: "Software Development Engineer II",
    company: "Amazon",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "emerald",
    roundsCleared: "Bar Raiser · Low-Level Design · Coding / DSA · Leadership Principles",
    workflowUsed: "Behavioral / STAR Preset + Alt+R Read Screen OCR",
    breakthrough:
      "Grounded every Leadership Principle answer in concrete production metrics from my uploaded resume highlights.",
    shortQuote:
      "Every Amazon round mixes coding speed with Leadership Principle depth. Having my exact incident metrics organized as crisp STAR anchors kept me sharp.",
    fullStory:
      "Amazon interviewers dig deep into ownership and customer impact follow-ups right after coding rounds. Before my loop, I saved my latency-reduction and on-call metrics in Quick Round AI's resume context. When the Bar Raiser probed a high-severity outage story, Behavioral / STAR mode pulled the exact situation, action, and measurable SLA recovery in speakable 30-second beats."
  },
  {
    id: "wei-chen-apple",
    name: "Wei Chen",
    initials: "WC",
    country: "China",
    city: "Beijing · Cupertino Track",
    role: "Senior iOS Frameworks Engineer",
    company: "Apple",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "magenta",
    roundsCleared: "Concurrency Deep Dive · UI Rendering Architecture · Cross-Team Panel",
    workflowUsed: "Deep Technical Preset + Edge Cases Follow-Up",
    breakthrough:
      "Articulated Swift actor reentrancy and Metal frame-pacing budgets concisely during rapid-fire probing.",
    shortQuote:
      "Apple hardware-software panels test low-level fundamentals relentlessly. Deep Technical mode kept my explanations tightly structured under pressure.",
    fullStory:
      "My frameworks panel jumped straight from thread-pool scheduling into frame-drop diagnostics and memory footprint limits. Whenever an interviewer layered a sudden edge-case constraint onto the discussion, clicking Edge Cases highlighted race conditions and weak-reference retain cycles immediately so I could address them before writing code."
  },
  {
    id: "maya-lin-perplexity",
    name: "Maya Lin",
    initials: "ML",
    country: "United States",
    city: "San Francisco, CA",
    role: "AI Search Infrastructure Engineer",
    company: "Perplexity",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "coral",
    roundsCleared: "Low-Latency Retrieval Design · Streaming Pipeline Coding · Founder Chat",
    workflowUsed: "30s Ring Buffer Replay + Speakable Bullets",
    breakthrough:
      "Caught a multi-part question about hybrid vector-BM25 reranking latency via the 30-second Replay buffer.",
    shortQuote:
      "Fast-moving AI teams ask rapid, layered questions. The 30-second audio ring buffer caught every nuance of the latency budget without asking to repeat.",
    fullStory:
      "In a live streaming search architecture interview, the panel asked three tightly coupled constraints around citation grounding, tail-latency hedging, and token streaming backpressure in one breath. Hitting Replay Last 30s captured the exact requirements cleanly so I addressed all three layers in order."
  },
  {
    id: "lukas-weber-nvidia",
    name: "Lukas Weber",
    initials: "LW",
    country: "Germany",
    city: "Munich, Germany",
    role: "CUDA & Systems Software Engineer",
    company: "NVIDIA",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "emerald",
    roundsCleared: "GPU Memory Hierarchy · C++ Concurrency · Kernel Optimization Screen",
    workflowUsed: "Coding / DSA Preset + Read Screen OCR",
    breakthrough:
      "Compared naive global-memory access against shared-memory tiling and warp occupancy trade-offs cleanly.",
    shortQuote:
      "Read Screen picked up the C++ kernel snippet directly from my shared editor and laid out shared-memory bank-conflict avoidance in seconds.",
    fullStory:
      "Technical panels in Munich go straight to hardware efficiency and cache locality. Using Alt+R on the shared C++ prompt let me confirm asymptotic complexity and warp divergence risks quietly while I walked the panel through coalesced memory loads and clean boundary guards."
  },
  {
    id: "priya-nair-deloitte",
    name: "Priya Nair",
    initials: "PN",
    country: "India",
    city: "Hyderabad, India",
    role: "Cloud Transformation Manager",
    company: "Deloitte",
    track: "consulting",
    trackLabel: "Big 4 & Consulting",
    accent: "violet",
    roundsCleared: "Enterprise Cloud Case · Stakeholder Alignment · Partner Interview",
    workflowUsed: "Quick Spoken Preset + Revision Bookmarks",
    breakthrough:
      "Translated multi-cloud migration risks into executive ROI milestones and phased cutover governance.",
    shortQuote:
      "Consulting panels expect crisp, business-first answers in 30 seconds. Quick Spoken mode stripped away jargon and focused on client impact.",
    fullStory:
      "Moving from hands-on delivery into Big 4 cloud advisory meant shifting how I speak to managing directors. Practicing with Quick Spoken (20–30s) and saving tricky compliance prompts into Revision Bookmarks helped me balance technical credibility with client governance."
  },
  {
    id: "oliver-bennett-kpmg",
    name: "Oliver Bennett",
    initials: "OB",
    country: "United Kingdom",
    city: "London, UK",
    role: "Technology Strategy Consultant",
    company: "KPMG",
    track: "consulting",
    trackLabel: "Big 4 & Consulting",
    accent: "amber",
    roundsCleared: "Architecture Advisory Case · Regulatory Readiness · Director Panel",
    workflowUsed: "System Design Preset + Teleprompter Highlighting",
    breakthrough:
      "Connected legacy core-banking modernization directly to auditability and zero-downtime rollout stages.",
    shortQuote:
      "London advisory interviews test calm clarity as much as technical breadth. Bolded teleprompter anchors kept every client case structured.",
    fullStory:
      "During my KPMG UK case interview, the partner challenged how a regulated financial client could adopt event-driven microservices without risking audit trails. Teleprompter highlights kept my compliance, idempotency, and phased migration milestones crystal clear."
  },
  {
    id: "tariq-mansoor-ey",
    name: "Tariq Mansoor",
    initials: "TM",
    country: "Afghanistan · UK",
    city: "Kabul-born · London, UK",
    role: "Data & Risk Advisory Specialist",
    company: "EY",
    track: "consulting",
    trackLabel: "Big 4 & Consulting",
    accent: "magenta",
    roundsCleared: "Data Governance Case · SQL & Analytics Screen · Behavioral Panel",
    workflowUsed: "Read Screen OCR + Behavioral / STAR Preset",
    breakthrough:
      "Combined SQL anomaly-detection logic with clear data-lineage accountability for enterprise audit teams.",
    shortQuote:
      "Across both SQL technical checks and Big 4 client scenarios, Quick Round AI kept my delivery calm, accurate, and easy to follow on video.",
    fullStory:
      "Having built my career from Kabul into London's financial risk advisory sector, switching rapidly between live SQL data-quality screens and partner stakeholder interviews used to feel jarring. Pairing Read Screen OCR for query edge cases with Behavioral STAR anchors gave me complete composure."
  },
  {
    id: "ahmad-zahir-rahimi-microsoft",
    name: "Ahmad Zahir Rahimi",
    initials: "AZ",
    country: "Afghanistan · Germany",
    city: "Kabul · Berlin, Germany",
    role: "Platform Reliability Engineer",
    company: "Microsoft",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "violet",
    roundsCleared: "Kubernetes Troubleshooting · Distributed Tracing · Culture & Growth Mindset",
    workflowUsed: "16kHz Listen + Deep Technical Breakdown",
    breakthrough:
      "Diagnosed cascading retry storms and circuit-breaker backoffs step by step during a live incident drill.",
    shortQuote:
      "Live incident troubleshooting on Teams moves fast. Earbud-safe system audio capture let me focus on root-cause logic instead of scribbling notes.",
    fullStory:
      "In my Microsoft Berlin SRE loop, the interviewer simulated an active cluster brownout over Teams while I wore Bluetooth headphones. Listen captured every metric clue directly from the call without echo, helping me walk systematically through backpressure, health probes, and blast-radius isolation."
  },
  {
    id: "kenji-takahashi-stripe",
    name: "Kenji Takahashi",
    initials: "KT",
    country: "Japan",
    city: "Tokyo, Japan",
    role: "Staff Payments Systems Engineer",
    company: "Stripe",
    track: "product",
    trackLabel: "Product Engineering",
    accent: "coral",
    roundsCleared: "API Integration Bug Hunt · Idempotency Design · Engineering Architecture",
    workflowUsed: "Alt+R Read Screen + Coding / DSA Preset",
    breakthrough:
      "Isolated webhook replay race conditions and database uniqueness constraints cleanly on the shared screen.",
    shortQuote:
      "Stripe's debugging rounds mirror real production codebases. Silent screen reading helped verify subtle webhook retry edge cases fast.",
    fullStory:
      "Tokyo engineering interviews at Stripe focus heavily on practical API correctness and idempotent state machines. Running Quick Round AI in a discreet side window kept my focus inside the shared repository while double-checking state-transition guards."
  },
  {
    id: "rohan-deshmukh-accenture",
    name: "Rohan Deshmukh",
    initials: "RD",
    country: "India",
    city: "Pune, India",
    role: "Enterprise AI Solutions Architect",
    company: "Accenture",
    track: "consulting",
    trackLabel: "Big 4 & Consulting",
    accent: "emerald",
    roundsCleared: "GenAI Architecture Proposal · Cost-Per-Query Modeling · Client Demo Round",
    workflowUsed: "System Design Preset + Mock Quiz Generator",
    breakthrough:
      "Backed every enterprise RAG proposal with realistic token cost bounds, evaluation harnesses, and fallback SLAs.",
    shortQuote:
      "Using the 5-question Mock Quiz between rounds exposed weak spots in cost estimation before my final managing-director review.",
    fullStory:
      "Accenture's enterprise AI panels ask tough follow-ups on guardrails, latency SLAs, and hybrid cloud deployment costs. Saving difficult prompts into my Revision deck and testing myself with the Mock Quiz turned vague architecture ideas into concrete numbers."
  },
  {
    id: "hana-sato-tcs",
    name: "Hana Sato",
    initials: "HS",
    country: "Japan",
    city: "Osaka, Japan",
    role: "Full-Stack Delivery Lead",
    company: "TCS",
    track: "consulting",
    trackLabel: "Big 4 & Consulting",
    accent: "amber",
    roundsCleared: "React & Node.js Live Review · Agile Delivery Case · Client Leadership Panel",
    workflowUsed: "Quick Spoken Preset + Transparent Overlay Window",
    breakthrough:
      "Balanced hands-on React hydration debugging with cross-timezone client delivery communication.",
    shortQuote:
      "The frosted light workspace overlay stayed crystal clear above my call window so I never had to glance away from the panel.",
    fullStory:
      "Leading global delivery accounts in Osaka means interviews test both technical debugging and calm leadership communication. Keeping Quick Round AI's frosted overlay just below my webcam kept my posture natural and my delivery concise."
  }
];

export function filterPlacementReviews(
  reviews: readonly PlacementReview[],
  track: "all" | HiringTrack
): PlacementReview[] {
  if (track === "all") return [...reviews];
  return reviews.filter((item) => item.track === track);
}

export function cyclePlacementReviewIndex(
  total: number,
  currentIndex: number,
  delta: 1 | -1
): number {
  if (total <= 0) return -1;
  return (currentIndex + delta + total) % total;
}

export function getCompanyMonogram(company: string): string {
  const cleaned = company.trim();
  if (!cleaned) return "QR";
  if (cleaned.length <= 3 && cleaned === cleaned.toUpperCase()) {
    return cleaned;
  }
  return cleaned.slice(0, 2).toUpperCase();
}
