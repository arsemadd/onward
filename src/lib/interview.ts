import { uid } from "./dates";
import type { InterviewPrep, JobAnalysis, PrepQuestion, QuestionCategory } from "./types";

/* ---------- skill dictionary ---------- */

const SKILLS: Record<string, string[]> = {
  Product: ["product strategy", "roadmap", "roadmapping", "prioritization", "prioritisation", "product discovery", "user research", "customer discovery", "a/b testing", "experimentation", "okrs", "kpis", "metrics", "go-to-market", "gtm", "product launch", "prd", "user stories", "backlog", "agile", "scrum", "kanban", "jira", "confluence", "figma", "product analytics", "amplitude", "mixpanel", "pricing", "monetization", "growth", "retention", "onboarding", "jobs to be done", "market research", "competitive analysis", "mvp", "product-led growth", "b2b", "b2c", "saas", "marketplace", "platform", "api", "ai", "machine learning", "llm", "generative ai"],
  Engineering: ["javascript", "typescript", "react", "next.js", "node.js", "python", "java", "go", "golang", "c#", ".net", "ruby", "php", "kotlin", "swift", "sql", "postgresql", "mysql", "mongodb", "redis", "graphql", "rest", "microservices", "aws", "azure", "gcp", "docker", "kubernetes", "terraform", "ci/cd", "git", "unit tests", "system design", "distributed systems", "scalability", "security", "devops", "linux", "html", "css", "tailwind", "vue", "angular"],
  Data: ["data analysis", "analytics", "sql", "python", "r", "excel", "tableau", "power bi", "looker", "dbt", "etl", "data modeling", "statistics", "dashboards", "bigquery", "snowflake", "spark", "data visualization", "forecasting"],
  Design: ["ux", "ui", "user experience", "interaction design", "visual design", "prototyping", "wireframes", "design systems", "usability testing", "accessibility", "figma", "sketch", "information architecture"],
  Marketing: ["seo", "sem", "content marketing", "email marketing", "social media", "paid ads", "google ads", "meta ads", "brand", "copywriting", "campaigns", "crm", "hubspot", "salesforce", "lead generation", "conversion", "funnel", "marketing automation"],
  Operations: ["operations", "process improvement", "project management", "program management", "vendor management", "budget", "forecast", "logistics", "supply chain", "compliance", "risk management", "sop", "automation", "n8n", "zapier", "make.com", "notion", "airtable"],
  Customer: ["customer success", "customer support", "account management", "client relationships", "onboarding", "churn", "upsell", "nps", "zendesk", "intercom", "sales", "negotiation", "pipeline", "quota"],
  People: ["stakeholder management", "cross-functional", "communication", "leadership", "mentoring", "coaching", "collaboration", "influence", "presentation", "written communication", "ownership", "problem solving", "problem-solving", "critical thinking", "decision making", "time management", "autonomy", "self-starter", "conflict resolution", "hiring"],
};

const ALIASES: Record<string, string> = { prioritisation: "prioritization", roadmapping: "roadmap", golang: "go", "problem-solving": "problem solving", gtm: "go-to-market" };

const FAMILY_HINTS: [string, RegExp][] = [
  ["Product", /\b(product (manager|owner|lead|director)|head of product|\bpm\b|product management)\b/i],
  ["Engineering", /\b(engineer|developer|software|frontend|front-end|backend|back-end|full[- ]?stack|devops|sre)\b/i],
  ["Data", /\b(data (analyst|scientist|engineer)|analytics|bi analyst|business intelligence)\b/i],
  ["Design", /\b(designer|ux|ui\/ux|product design)\b/i],
  ["Marketing", /\b(marketing|growth marketer|seo|content|brand)\b/i],
  ["Customer", /\b(customer success|account manager|support|sales|business development)\b/i],
  ["Operations", /\b(operations|project manager|program manager|coordinator|automation)\b/i],
];

const SECTION_HEADS: [keyof Pick<JobAnalysis, "responsibilities" | "requirements" | "niceToHave">, RegExp][] = [
  ["niceToHave", /^(nice to have|bonus|preferred|pluses?|it'?s a plus|good to have|desirable)/i],
  ["requirements", /^(requirements|qualifications|what you('ll)? (need|bring)|who you are|about you|skills|must have|you have|you('ll)? have|experience|what we('re)? looking for|minimum qualifications)/i],
  ["responsibilities", /^(responsibilities|what you('ll)? do|the role|your role|in this role|duties|key responsibilities|day to day|your impact|what you will be doing|you will)/i],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const clean = (s: string) => s.replace(/^[\s•·*\-–—●▪◦○✓✔➤>]+/, "").replace(/^\d{1,2}[.)]\s+/, "").replace(/\s+/g, " ").trim();
const cleanTitle = (s: string) => s.replace(/\s*[-–—|(,]\s*(remote|hybrid|on-?site|full[- ]time|part[- ]time|contract)\b.*$/i, "").trim();

const ACTION_VERBS = /^(own|lead|drive|build|manage|define|deliver|partner|work|collaborate|conduct|run|design|develop|create|launch|ship|analy[sz]e|improve|support|coordinate|write|maintain|establish|oversee|identify|translate|champion|mentor|grow|scale|optimi[sz]e|implement|plan|prioriti[sz]e|communicate|present|research|test|monitor|ensure|help|set|shape|act|partner)\b/i;
export function analyzeJobPost(text: string, roleHint = ""): JobAnalysis {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lower = ` ${text.toLowerCase()} `;

  const counts = new Map<string, { weight: number; group: string }>();
  for (const [group, list] of Object.entries(SKILLS)) {
    for (const raw of list) {
      const name = ALIASES[raw] ?? raw;
      const n = (lower.match(new RegExp(`(^|[^a-z0-9])${escapeRe(raw)}(?=$|[^a-z0-9])`, "g")) ?? []).length;
      if (!n) continue;
      const prev = counts.get(name);
      counts.set(name, { weight: (prev?.weight ?? 0) + n, group: prev?.group ?? group });
    }
  }
  const found = [...counts].map(([name, v]) => ({ name, ...v }));
  for (const short of found) {
    for (const long of found) {
      if (long !== short && long.name.includes(short.name) && new RegExp(`(^|[^a-z0-9])${escapeRe(short.name)}(?=$|[^a-z0-9])`).test(long.name)) short.weight -= long.weight;
    }
  }
  const skills = found.filter((s) => s.weight > 0).sort((a, b) => b.weight - a.weight).slice(0, 18);

  const buckets: Pick<JobAnalysis, "responsibilities" | "requirements" | "niceToHave"> = { responsibilities: [], requirements: [], niceToHave: [] };
  let current: keyof typeof buckets | null = null;
  for (const line of lines) {
    const head = line.replace(/[:：]\s*$/, "");
    const matched = head.length < 60 ? SECTION_HEADS.find(([, re]) => re.test(head)) : undefined;
    if (matched) {
      current = matched[0];
      const rest = clean(line.split(/[:：]/).slice(1).join(":"));
      if (rest.length > 15) buckets[current].push(rest);
      continue;
    }
    if (/^(about (us|the company)|benefits|perks|what we offer|why join|compensation|salary|how to apply|equal opportunity)/i.test(head)) {
      current = null;
      continue;
    }
    const item = clean(line);
    if (current && item.length > 15 && item.length < 260) buckets[current].push(item);
  }
  if (!buckets.responsibilities.length && !buckets.requirements.length) {
    const sentences = text.split(/(?<=[.!?])\s+|\n/).map(clean).filter((s) => s.length > 25 && s.length < 220);
    buckets.responsibilities = sentences.filter((s) => /\b(you will|you'll|responsible|own|lead|drive|build|manage|work with|collaborate|define|deliver)\b/i.test(s)).slice(0, 8);
    buckets.requirements = sentences.filter((s) => /\b(years|experience|proficien|knowledge of|familiar|degree|ability to|strong|excellent)\b/i.test(s)).slice(0, 8);
  }

  const titleLine = lines.find((l) => l.length < 80 && FAMILY_HINTS.some(([, re]) => re.test(l)));
  const title = roleHint || (titleLine ? cleanTitle(titleLine) : undefined);
  const famText = `${roleHint} ${title ?? ""}`;
  const family =
    FAMILY_HINTS.find(([, re]) => re.test(famText))?.[0] ??
    Object.entries(skills.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.group]: (acc[s.group] ?? 0) + s.weight }), {})).filter(([g]) => g !== "People").sort((a, b) => b[1] - a[1])[0]?.[0] ??
    "General";
  const years = Math.max(0, ...[...text.matchAll(/(\d{1,2})\+?\s*(?:-\s*\d+\s*)?years?/gi)].map((m) => Number(m[1])).filter((n) => n < 25));
  const seniority =
    /\b(head of|director|vp|vice president|principal)\b/i.test(famText) ? "Leadership"
    : /\b(senior|sr\.?|lead|staff)\b/i.test(famText) || years >= 5 ? "Senior"
    : /\b(junior|jr\.?|entry|graduate|intern|associate)\b/i.test(famText) || (years > 0 && years <= 2) ? "Junior"
    : "Mid-level";

  const themes: string[] = [];
  const t = lower;
  if (/stakeholder|cross-functional|partner with|work closely/.test(t)) themes.push("Working across teams and stakeholders");
  if (/data|metric|kpi|analytics|measure/.test(t)) themes.push("Data-informed decisions and metrics");
  if (/customer|user|client/.test(t)) themes.push("Customer and user focus");
  if (/fast-paced|startup|ambigu|scrappy|zero to one|0 to 1/.test(t)) themes.push("Ambiguity and a fast pace");
  if (/lead|mentor|manage a team|people manager|coach/.test(t)) themes.push("Leadership and mentoring");
  if (/remote|async|distributed|time zone/.test(t)) themes.push("Remote, asynchronous collaboration");
  if (/own|ownership|end-to-end|accountab/.test(t)) themes.push("Ownership end to end");
  if (/ai|machine learning|llm|automation/.test(t)) themes.push("AI and automation");
  if (/communicat|present|writ/.test(t)) themes.push("Clear communication");

  return { title: title || undefined, family, seniority, skills, responsibilities: buckets.responsibilities.slice(0, 10), requirements: buckets.requirements.slice(0, 10), niceToHave: buckets.niceToHave.slice(0, 6), themes: themes.slice(0, 6) };
}

/* ---------- question generation ---------- */

const STAR = ["Situation: set the scene in one or two sentences", "Task: what you were responsible for", "Action: what *you* did — be specific", "Result: the outcome, with a number if you can"];

const SKILL_QUESTIONS: Record<string, string> = {
  prioritization: "You have more requests than capacity. Walk me through how you decide what gets built next.",
  roadmap: "How do you build a roadmap and keep it honest when priorities change?",
  "product strategy": "How would you define the product strategy for the next 12 months if you joined us?",
  metrics: "Which metrics would you track for this product, and what would your north star be?",
  kpis: "Tell me about a KPI you moved. What did you change and how did you know it worked?",
  "a/b testing": "How would you design an A/B test for a new feature, and how would you decide when to stop it?",
  experimentation: "Describe an experiment that failed. What did you learn and what did you do next?",
  "user research": "How do you decide what to learn from users, and how do you turn interviews into decisions?",
  "product discovery": "Walk me through your discovery process from a vague problem to a validated solution.",
  "go-to-market": "How have you worked with marketing and sales to launch something? What made it succeed or fail?",
  agile: "How do you run sprints, and what do you do when a sprint goes off track?",
  scrum: "What is your role in sprint planning and refinement, and how do you write a good user story?",
  jira: "How do you keep a backlog in Jira healthy and useful for the team?",
  requirements: "How do you write requirements so engineers and designers know exactly what to build?",
  "stakeholder management": "Tell me about a time a senior stakeholder disagreed with you. How did you handle it?",
  "cross-functional": "Describe a project where you had to align engineering, design and business. What was hard?",
  communication: "How would you explain a complex technical trade-off to a non-technical executive?",
  leadership: "Tell me about a time you led without formal authority.",
  mentoring: "How have you helped someone on your team grow?",
  sql: "How would you use SQL to find which users churned last month and what they had in common?",
  "data analysis": "Walk me through an analysis you did that changed a decision.",
  dashboards: "What makes a dashboard useful rather than decorative? Give an example you built.",
  "system design": "Design a system for this company's core feature. Where are the bottlenecks?",
  scalability: "Tell me about a time something didn't scale. How did you find out and what did you fix?",
  testing: "How do you decide what to test, and how much is enough?",
  security: "How do you think about security and privacy when shipping a new feature?",
  "design systems": "How have you built or contributed to a design system, and how did you get adoption?",
  "usability testing": "Walk me through how you run a usability test and act on the results.",
  accessibility: "How do you make sure what you ship is accessible?",
  seo: "How would you grow organic traffic for us in the next six months?",
  "customer success": "Tell me about an at-risk customer you turned around.",
  churn: "Our churn went up 20% last quarter. How would you investigate?",
  automation: "Tell me about a process you automated. What was the impact?",
  n8n: "Describe an automation workflow you built (e.g. with n8n). How did you handle errors and edge cases?",
  ai: "How would you use AI to improve this product, and how would you measure whether it helps users?",
  llm: "What are the risks of putting an LLM in front of users, and how would you mitigate them?",
  "project management": "How do you keep a project on schedule when dependencies slip?",
  remote: "How do you stay effective and visible working remotely across time zones?",
  "problem solving": "Tell me about the hardest problem you've solved at work.",
  ownership: "Tell me about something you owned end to end, from idea to results.",
  negotiation: "Describe a negotiation where you had to find a compromise.",
};

const FAMILY_BANK: Record<string, string[]> = {
  Product: ["Pick a product you love. How would you improve it, and how would you measure success?", "How do you say no to a feature request from an important customer?", "Tell me about a product decision you made with incomplete data."],
  Engineering: ["Walk me through a technical decision you'd make differently now.", "How do you approach debugging a production issue you've never seen?", "Tell me about a code review where you disagreed with the reviewer."],
  Data: ["How would you explain a surprising result to stakeholders who don't trust it?", "How do you check that your data is correct before you share an analysis?"],
  Design: ["Walk me through a project in your portfolio — the problem, your process and the outcome.", "How do you handle feedback you disagree with?"],
  Marketing: ["Walk me through a campaign you ran end to end. What were the results?", "How do you decide where to spend a limited marketing budget?"],
  Customer: ["Tell me about a difficult customer conversation and how you handled it.", "How do you balance customer requests with what the business can deliver?"],
  Operations: ["Tell me about a process you improved. How did you measure the improvement?", "How do you handle competing deadlines from different teams?"],
  General: ["Tell me about a project you're proud of.", "How do you prioritise when everything feels urgent?"],
};

function q(category: QuestionCategory, text: string, why?: string, tips?: string[]): PrepQuestion {
  return { id: uid(), text, category, why, tips, status: "todo", recordings: [] };
}

function toBehavioral(item: string): string {
  const s = item.replace(/[.;]$/, "");
  const lowerFirst = s.charAt(0).toLowerCase() + s.slice(1);
  if (/^(you will|you'll)\s/i.test(s)) return `This role says you'll ${s.replace(/^(you will|you'll)\s/i, "")}. Tell me about a time you did something similar.`;
  if (/^(experience|proven|demonstrated|track record|hands-on)/i.test(s)) return `Tell me about your ${lowerFirst.replace(/^(proven |demonstrated )/, "")}. Give a concrete example.`;
  if (/^\d+\+?\s*(-\s*\d+\s*)?years/i.test(s)) return `The role asks for ${lowerFirst}. Walk me through the most relevant part of your experience.`;
  if (/^(strong|excellent|solid|deep|good|great|exceptional)\s/i.test(s)) return `How have you shown ${lowerFirst.replace(/^(strong|excellent|solid|deep|good|great|exceptional)\s/i, "strong ")} in a past role?`;
  if (/^(comfortable|able|ability|capable|passion|passionate|curious|self)/i.test(s)) return `The post asks for someone “${lowerFirst}”. What's your best example of that?`;
  if (ACTION_VERBS.test(s)) return `Tell me about a time you had to ${lowerFirst.replace(/^to\s/i, "")}. What was the result?`;
  return `The role involves “${s}”. Tell me about your most relevant experience.`;
}

/** Builds a tailored question set from the job post, entirely on-device. */
export function generateQuestions(prep: Pick<InterviewPrep, "company" | "role">, a: JobAnalysis): PrepQuestion[] {
  const company = prep.company || "this company";
  const role = prep.role || a.title || "this role";
  const out: PrepQuestion[] = [
    q("opener", "Tell me about yourself.", "Almost every interview opens with this.", ["Present → past → future in under 2 minutes", `End with why ${role} is the logical next step`, "Mention one or two achievements that match the job post"]),
    q("motivation", `Why do you want to work at ${company}?`, "Tests whether you researched the company.", ["Name something specific: product, mission, customers or recent news", "Connect it to your own experience or values"]),
    q("motivation", `Why are you a good fit for ${role}?`, "Checks you understood the job.", [`Pick the top 3 requirements${a.skills[0] ? ` (e.g. ${a.skills.slice(0, 3).map((s) => s.name).join(", ")})` : ""} and give proof for each`]),
  ];

  for (const r of a.responsibilities.slice(0, 4)) out.push(q("behavioral", toBehavioral(r), `Responsibility in the post: “${r}”`, STAR));
  for (const r of a.requirements.slice(0, 3)) out.push(q("behavioral", toBehavioral(r), `Requirement in the post: “${r}”`, STAR));

  const usedSkill = new Set<string>();
  for (const s of a.skills) {
    const text = SKILL_QUESTIONS[s.name];
    if (!text || usedSkill.size >= 6) continue;
    usedSkill.add(s.name);
    out.push(q(s.group === "People" ? "behavioral" : "technical", text, `“${s.name}” appears ${s.weight}× in the job post.`, s.group === "People" ? STAR : ["Name the tools or framework you use", "Walk through a real example, not a hypothetical", "Finish with the trade-offs you considered"]));
  }
  for (const s of a.skills.filter((x) => !usedSkill.has(x.name) && x.group !== "People").slice(0, 3)) {
    out.push(q("technical", `Tell me about your hands-on experience with ${s.name}. What did you do, and what changed because of it?`, `“${s.name}” is mentioned in the job post.`, ["Be specific about scope and your role", "Mention outcomes and what you'd do differently"]));
  }

  for (const text of FAMILY_BANK[a.family] ?? FAMILY_BANK.General) out.push(q("role", text, `Common in ${a.family.toLowerCase()} interviews.`));

  if (a.seniority === "Senior" || a.seniority === "Leadership") {
    out.push(q("behavioral", "Tell me about a time you changed the direction of a team or project.", `${a.seniority} roles are judged on influence.`, STAR));
    out.push(q("behavioral", "How do you develop the people around you?", "Seniority signals mentoring expectations."));
  }
  if (a.themes.includes("Ambiguity and a fast pace")) out.push(q("behavioral", "Tell me about a time you had to deliver with unclear requirements.", "The post mentions ambiguity or a fast pace.", STAR));
  if (a.themes.includes("Remote, asynchronous collaboration")) out.push(q("behavioral", "How do you communicate progress and blockers when working remotely?", "This is a remote or distributed role."));

  out.push(
    q("behavioral", "Tell me about a mistake you made and what you learned.", "Tests self-awareness.", STAR),
    q("motivation", "Where do you see yourself in two to three years?", "Tests whether the role fits your direction."),
    q("motivation", "What are your salary expectations?", "Usually asked in screening.", ["Research the range first", "Give a range anchored on the market, not your current pay"]),
    q("closing", "Do you have any questions for us?", "Always asked at the end — never say no.", suggestedQuestionsToAsk(prep, a)),
  );

  const seen = new Set<string>();
  return out.filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true)));
}

export function suggestedQuestionsToAsk(prep: Pick<InterviewPrep, "company" | "role">, a: JobAnalysis): string[] {
  const list = [
    "What does success look like in the first 90 days?",
    "What is the biggest challenge the team is facing right now?",
    `How is ${a.skills[0]?.name ?? "performance"} measured for this role?`,
    "How does the team make decisions when people disagree?",
    "What do you enjoy most about working here?",
  ];
  if (a.themes.includes("Remote, asynchronous collaboration")) list.push("How does the team collaborate across time zones?");
  if (a.seniority !== "Junior") list.push("What would you expect me to own in the first six months?");
  return list.slice(0, 6);
}

/* ---------- fit check ---------- */

export function fitCheck(a: JobAnalysis, background: string) {
  const bg = ` ${background.toLowerCase()} `;
  const has = (name: string) => new RegExp(`(^|[^a-z0-9])${escapeRe(name)}(?=$|[^a-z0-9])`).test(bg);
  const matched = a.skills.filter((s) => has(s.name));
  const missing = a.skills.filter((s) => !has(s.name));
  const total = a.skills.reduce((s, x) => s + x.weight, 0) || 1;
  const score = Math.round((matched.reduce((s, x) => s + x.weight, 0) / total) * 100);
  return { matched, missing, score };
}

/* ---------- answer analysis (local, from transcript) ---------- */

const FILLERS = ["um", "uh", "erm", "like", "you know", "basically", "actually", "literally", "sort of", "kind of", "i mean"];

export function analyzeAnswer(transcript: string, durationSec: number) {
  const text = ` ${transcript.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, " ")} `;
  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  const wpm = durationSec > 5 ? Math.round(words / (durationSec / 60)) : 0;
  const fillers = FILLERS.map((f) => ({ word: f, n: (text.match(new RegExp(` ${escapeRe(f)} `, "g")) ?? []).length })).filter((f) => f.n > 0).sort((a, b) => b.n - a.n);
  const fillerCount = fillers.reduce((s, f) => s + f.n, 0);
  const star = {
    situation: /\b(when i was|at my (last|previous)|in my role|we were|the situation|context|at the time)\b/.test(text),
    task: /\b(my (goal|task|job|responsibility)|i was responsible|i needed to|i had to|the challenge)\b/.test(text),
    action: /\b(i (built|led|created|decided|designed|wrote|analysed|analyzed|organised|organized|set up|launched|talked|worked|implemented|proposed))\b/.test(text),
    result: /\b(result|as a result|which led|increased|decreased|reduced|improved|saved|grew|\d+ ?%|percent)\b/.test(text),
  };
  const tips: string[] = [];
  if (durationSec < 45) tips.push("Short answer — add a concrete example with a result.");
  if (durationSec > 180) tips.push("Over 3 minutes — tighten to the key points (aim for 1.5–2.5 min).");
  if (words > 60 && wpm > 170) tips.push(`Fast pace (${wpm} words/min) — slow down and pause between points.`);
  if (words > 60 && wpm < 100) tips.push(`Slow pace (${wpm} words/min) — practise until the story flows.`);
  if (words && fillerCount / words > 0.04) tips.push(`Many filler words (${fillerCount}) — pause silently instead of “${fillers[0].word}”.`);
  if (words > 40 && !star.result) tips.push("No clear result — finish with the outcome and a number.");
  if (words > 40 && !star.action) tips.push("Say what *you* did (“I built…”, “I decided…”) not just “we”.");
  const weCount = (text.match(/ we /g) ?? []).length;
  const iCount = (text.match(/ i /g) ?? []).length;
  if (weCount > iCount * 2 && weCount > 4) tips.push("Lots of “we” — make your own contribution clear.");
  return { words, wpm, fillers, fillerCount, star, tips };
}

/* ---------- readiness ---------- */

export function readiness(p: InterviewPrep) {
  const total = p.questions.length || 1;
  const confident = p.questions.filter((x) => x.status === "confident").length;
  const drafted = p.questions.filter((x) => x.status === "drafted").length;
  const practised = p.questions.filter((x) => x.recordings.length > 0).length;
  const pct = Math.round(((confident + drafted * 0.5) / total) * 70 + (Math.min(p.mocks.length, 3) / 3) * 30);
  return { pct: Math.min(100, pct), confident, drafted, practised, total: p.questions.length };
}

export const CATEGORY_META: Record<QuestionCategory, { label: string; tone: "accent" | "info" | "warn" | "success" | "neutral" | "warm" | "danger" }> = {
  opener: { label: "Opener", tone: "accent" },
  motivation: { label: "Motivation", tone: "warm" },
  behavioral: { label: "Behavioural", tone: "info" },
  technical: { label: "Skills", tone: "success" },
  role: { label: "Role", tone: "warn" },
  closing: { label: "Closing", tone: "neutral" },
  custom: { label: "My question", tone: "neutral" },
};