"use client";

const PRODUCT_COMPANIES = [
  "Google",
  "Microsoft",
  "Amazon",
  "Apple",
  "Meta",
  "Netflix",
  "Adobe",
  "Salesforce",
  "Uber",
  "Atlassian",
  "NVIDIA",
  "Stripe"
] as const;

const SERVICE_COMPANIES = [
  "TCS",
  "Infosys",
  "Wipro",
  "Accenture",
  "Cognizant",
  "Capgemini",
  "IBM",
  "Deloitte",
  "HCLTech",
  "Tech Mahindra"
] as const;

function CompanyWordmark({ name, accent }: { name: string; accent: "violet" | "emerald" }) {
  const monogram = name.slice(0, 2).toUpperCase();
  return (
    <div
      className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-white text-[#334155] shadow-[0_6px_20px_-6px_rgba(15,23,42,0.08),0_1px_4px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-0.5 shrink-0 select-none ${
        accent === "violet"
          ? "hover:text-[#6d28d9] hover:shadow-[0_12px_24px_-8px_rgba(124,58,237,0.2)]"
          : "hover:text-[#047857] hover:shadow-[0_12px_24px_-8px_rgba(52,211,153,0.24)]"
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold ${
          accent === "violet"
            ? "bg-[#f5f3ff] text-[#7c3aed]"
            : "bg-[#ecfdf5] text-[#059669]"
        }`}
      >
        {monogram}
      </span>
      <span className="font-landing-sans text-sm font-semibold tracking-tight whitespace-nowrap">
        {name}
      </span>
    </div>
  );
}

export function CompanyMarquee() {
  return (
    <section
      aria-label="Interview preparation coverage across companies"
      className="py-16 bg-white overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-6 mb-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
            Interview Preparation Coverage
          </p>
          <h2 className="font-landing-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0f172a]">
            Built for technical rounds across product and consulting hiring tracks.
          </h2>
        </div>
        <p className="text-xs text-[#64748b] max-w-sm leading-relaxed">
          Hover or focus to pause. Representative hiring targets only—not affiliated with or endorsed by these companies.
        </p>
      </div>

      <div className="space-y-5">
        {/* Row 1: Product-Based Companies */}
        <div>
          <div className="max-w-[1200px] mx-auto px-6 mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            Product Engineering Rounds
          </div>
          <div className="qr-marquee-group relative overflow-hidden py-1.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-white to-transparent z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-white to-transparent z-10"
            />
            <div className="qr-marquee-track-left gap-3.5 px-3">
              <div className="flex items-center gap-3.5">
                {PRODUCT_COMPANIES.map((company) => (
                  <CompanyWordmark key={`p1-${company}`} name={company} accent="violet" />
                ))}
              </div>
              <div className="qr-marquee-duplicate flex items-center gap-3.5" aria-hidden="true">
                {PRODUCT_COMPANIES.map((company) => (
                  <CompanyWordmark key={`p2-${company}`} name={company} accent="violet" />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Row 2: Service & Consulting Companies */}
        <div>
          <div className="max-w-[1200px] mx-auto px-6 mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
            IT Services &amp; Global Consulting Rounds
          </div>
          <div className="qr-marquee-group relative overflow-hidden py-1.5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28 bg-gradient-to-r from-white to-transparent z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28 bg-gradient-to-l from-white to-transparent z-10"
            />
            <div className="qr-marquee-track-right gap-3.5 px-3">
              <div className="flex items-center gap-3.5">
                {SERVICE_COMPANIES.map((company) => (
                  <CompanyWordmark key={`s1-${company}`} name={company} accent="emerald" />
                ))}
              </div>
              <div className="qr-marquee-duplicate flex items-center gap-3.5" aria-hidden="true">
                {SERVICE_COMPANIES.map((company) => (
                  <CompanyWordmark key={`s2-${company}`} name={company} accent="emerald" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
