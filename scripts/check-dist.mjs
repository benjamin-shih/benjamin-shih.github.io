import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const siteUrl = "https://benjamin-shih.github.io";
const requiredPages = [
  "index.html",
  "research/index.html",
  "background/index.html",
  "contact/index.html",
];
const requiredAssets = [
  ...["ben", "spring", "wisteria", "swallows", "hills"].map(
    (name) => `assets/${name}.webp`,
  ),
  ...[1, 2, 3, 4].map((n) => `assets/f${n}.woff2`),
  "assets/profile-photo.jpg",
  "assets/temporal-learning-capacity-thesis.pdf",
  "assets/temporal-learning-capacity-slides.pdf",
];
const requiredRootFiles = [
  "favicon.svg",
  "favicon-32.png",
  "apple-touch-icon.png",
  "og.svg",
  "robots.txt",
  "sitemap.xml",
];

function fail(message) {
  console.error(`check-dist: ${message}`);
  process.exitCode = 1;
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(fullPath);
    return fullPath;
  });
}

function resolveLocalReference(reference, htmlFile) {
  const cleaned = reference.split("#")[0].split("?")[0];
  if (!cleaned || /^(https?:|mailto:|tel:|data:|javascript:)/i.test(cleaned))
    return null;

  const absolutePath = cleaned.startsWith("/")
    ? path.join(dist, cleaned.slice(1))
    : path.resolve(path.dirname(htmlFile), cleaned);

  if (existsSync(absolutePath) && statSync(absolutePath).isFile())
    return absolutePath;
  if (existsSync(absolutePath) && statSync(absolutePath).isDirectory()) {
    return path.join(absolutePath, "index.html");
  }
  if (!path.extname(absolutePath)) return path.join(absolutePath, "index.html");
  return absolutePath;
}

if (!existsSync(dist))
  fail("dist directory is missing; run npm run build first");

for (const page of requiredPages) {
  if (!existsSync(path.join(dist, page)))
    fail(`required page missing: ${page}`);
}

for (const asset of requiredAssets) {
  if (!existsSync(path.join(dist, asset)))
    fail(`required asset missing: ${asset}`);
}

for (const file of requiredRootFiles) {
  if (!existsSync(path.join(dist, file)))
    fail(`required root file missing: ${file}`);
}

if (existsSync(path.join(dist, "robots.txt"))) {
  const robots = readFileSync(path.join(dist, "robots.txt"), "utf8");
  if (!robots.includes(`${siteUrl}/sitemap.xml`))
    fail("robots.txt is missing the sitemap URL");
}

if (existsSync(path.join(dist, "sitemap.xml"))) {
  const sitemap = readFileSync(path.join(dist, "sitemap.xml"), "utf8");
  for (const urlPath of ["/", "/background/"]) {
    if (!sitemap.includes(`${siteUrl}${urlPath}`))
      fail(`sitemap.xml is missing ${urlPath}`);
  }
}

for (const [route, target] of [
  ["research", "/#research"],
  ["contact", "/"],
]) {
  const html = readFileSync(path.join(dist, route, "index.html"), "utf8");
  if (
    !html.includes('http-equiv="refresh"') ||
    !html.includes(`url=${target}"`)
  ) {
    fail(`/${route}/ should redirect to ${target}`);
  }
}

for (const page of ["index.html", "background/index.html"]) {
  const html = readFileSync(path.join(dist, page), "utf8");
  if (/noindex|mailto:|benjamin\.shih@stanford\.edu/.test(html))
    fail(`Check indexing and email privacy on ${page}`);
  if (
    !html.includes('href="/favicon.svg"') ||
    !html.includes('href="/apple-touch-icon.png"')
  )
    fail(`Missing icons on ${page}`);
}

const researchPage = path.join(dist, "index.html");
if (existsSync(researchPage)) {
  const researchHtml = readFileSync(researchPage, "utf8");
  const requiredResearchMarkup = [
    'id="research"',
    'class="works"',
    'class="refs"',
    "benjamin [dot] shih [at] stanford [dot] edu",
    'href="/background/"',
    'href="/assets/temporal-learning-capacity-thesis.pdf"',
    'href="/assets/temporal-learning-capacity-slides.pdf"',
    "How Do Language Models Choose Between Context and Memory?",
    "When Does Activation Steering Change What a Model Computes From?",
    "Transformers as Neural Operators for Solutions of Differential Equations with Finite Regularity",
    "NeurIPS Workshop on Interpretability as a Science: Toward Rigorous Foundations for Understanding LLMs",
    "NeurIPS Workshop on Interpreting Agent Behavior",
    "<strong>Oral</strong>",
  ];

  for (const snippet of requiredResearchMarkup) {
    if (!researchHtml.includes(snippet))
      fail(`research page is missing expected markup: ${snippet}`);
  }

  const staleResearchMarkup = [
    "Selected research",
    "https://arxiv.org/pdf/",
    "Under review",
    "arXiv preprint",
    "Do Models Read What They Write? Causal Registers in Scratchpad Reasoning",
    "Oral presentation",
    "(oral)",
    "(IAB)",
    "top 5 papers",
    "arXiv:2609.00753",
    "arXiv:2606.29522",
    "https://interpscience.github.io/",
    "https://iab-agents.github.io/",
  ];

  for (const snippet of staleResearchMarkup) {
    if (researchHtml.includes(snippet))
      fail(`research page includes stale publication markup: ${snippet}`);
  }
}

const htmlFiles = existsSync(dist)
  ? walk(dist).filter((file) => file.endsWith(".html"))
  : [];
const attrPattern = /\b(?:href|src)=["']([^"']+)["']/g;

for (const file of htmlFiles) {
  const html = readFileSync(file, "utf8");
  for (const match of html.matchAll(attrPattern)) {
    const target = resolveLocalReference(match[1], file);
    if (target && !existsSync(target)) {
      fail(
        `${path.relative(dist, file)} references missing local file: ${match[1]}`,
      );
    }
  }
}

if (!process.exitCode) {
  console.log(
    `check-dist: ${requiredPages.length} pages, ${requiredAssets.length} assets, ${requiredRootFiles.length} root files, and ${htmlFiles.length} html files passed`,
  );
}
