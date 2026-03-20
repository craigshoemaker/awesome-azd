#!/usr/bin/env node

/**
 * Generate ACA Template Catalog Article
 *
 * Reads website/static/templates.json, filters templates tagged for
 * Azure Container Apps, categorizes them by use-case, and writes a
 * Markdown article to docs/container-apps-templates.md.
 *
 * Usage:
 *   node .github/scripts/generate-aca-article.js
 */

const fs = require("fs");
const path = require("path");

// ---------------------------------------------------------------------------
// Tag ID → human-readable label map
// ---------------------------------------------------------------------------
const TAG_LABELS = {
  // Special
  msft: "Microsoft",
  community: "Community",
  new: "New",
  popular: "Popular",
  aicollection: "AI Collection",

  // Languages
  javascript: "JavaScript",
  typescript: "TypeScript",
  dotnetCsharp: ".NET/C#",
  java: "Java",
  python: "Python",
  nodejs: "Node.js",
  php: "PHP",
  ruby: "Ruby",
  go: "Go",

  // Frameworks & libraries
  fastapi: "FastAPI",
  flask: "Flask",
  django: "Django",
  nestjs: "NestJS",
  spring: "Spring",
  quarkus: "Quarkus",
  javaee: "JavaEE",
  vuejs: "Vue.js",
  reactjs: "React",
  angular: "Angular",
  streamlit: "Streamlit",
  blazor: "Blazor",
  rubyonrails: "Ruby on Rails",
  nextjs: "Next.js",
  semantickernel: "Semantic Kernel",
  kernelmemory: "Kernel Memory",
  rag: "Retrieval-Augmented Generation",
  langchain: "LangChain",
  langchain4j: "LangChain4j",
  autogen: "Microsoft AutoGen",
  chainlit: "Chainlit",
  microfrontend: "Micro Frontend",
  thymeleaf: "Thymeleaf",

  // Tools & patterns
  dapr: "Dapr",
  keda: "KEDA",
  helm: "Helm",
  gpt: "GPT",
  msal: "Microsoft Authentication Library",
  featuremanagement: "Microsoft Feature Management",
  powershell: "PowerShell",
  dab: "Data API builder",
  aspire: ".NET Aspire",
  mcp: "Model Context Protocol",
  jupyter: "Jupyter Notebooks",
  "dall-e": "DALL-E",
  webcomponents: "Web Components",
  sap: "SAP",
  sapcloudsdk: "SAP Cloud SDK",
  sapcap: "SAP CAP",

  // IaC
  bicep: "Bicep",
  terraform: "Terraform",

  // Databases (non-Azure)
  mongodb: "MongoDB",
  neondb: "Neon Serverless Postgres",
  prometheus: "Prometheus",
  pinecone: "Pinecone",

  // Azure services
  aca: "Azure Container Apps",
  appservice: "Azure App Service",
  functions: "Azure Functions",
  swa: "Azure Static Web Apps",
  aks: "Azure Kubernetes Service",
  cosmosdb: "Azure Cosmos DB",
  azuresql: "Azure SQL",
  "azuredb-postgreSQL": "Azure PostgreSQL",
  "azuredb-mySQL": "Azure MySQL",
  openai: "Azure OpenAI Service",
  azureai: "Azure AI Service",
  aisearch: "Azure AI Search",
  aifoundry: "Azure AI Foundry",
  speechservice: "Azure Speech Services",
  keyvault: "Azure Key Vault",
  monitor: "Azure Monitor",
  appinsights: "Azure Application Insights",
  loganalytics: "Azure Log Analytics",
  blobstorage: "Azure Blob Storage",
  azurestorage: "Azure Storage",
  servicebus: "Azure Service Bus",
  vnets: "Azure Virtual Networks",
  apim: "Azure API Management",
  azurecdn: "Azure CDN",
  frontdoor: "Azure Front Door",
  grafana: "Azure Managed Grafana",
  azurespringapps: "Azure Spring Apps",
  rediscache: "Azure Cache for Redis",
  agw: "Azure Application Gateway",
  azurebot: "Azure AI Bot Service",
  ade: "Azure Deployment Environments",
  eventhub: "Azure Event Hubs",
  azureappconfig: "Azure App Configuration",
  apicenter: "Azure API Center",
  eventgrid: "Azure Event Grid",
  diagnosticsettings: "Azure Diagnostic Settings",
  logicapps: "Azure Logic Apps",
  managedidentity: "Azure Managed Identity",
  serviceprincipal: "Azure Service Principal",
  azuredatafactory: "Azure Data Factory",
  virtualmachine: "Azure Virtual Machine",
  sentinel: "Azure Sentinel",
  trafficmgr: "Azure Traffic Manager",
  purview: "Azure Purview",
  backup: "Azure Backup",
  recoveryvault: "Azure Site Recovery Vault",
  loadtesting: "Azure Load Testing",
  hyperv: "Azure Hyper-V Host",
  fabric: "Microsoft Fabric",
  vmsqlserver: "SQL Server on Azure VMs",
  avset: "Azure Availability Set",
  bastion: "Azure Bastion",
  privateEndpoints: "Azure Private Endpoints",
  privatelink: "Azure Private Link",
  loadbalancer: "Azure Load Balancer",

  // Topics
  kubernetes: "Kubernetes",
  dataverse: "Dataverse",
  webapps: "Web Apps",
  serverlessapi: "Serverless API",
  sharepoint: "SharePoint",
  datascience: "Data Science",
  enterprisepatterns: "Enterprise App Patterns",
  ai: "Artificial Intelligence",
  platformengineering: "Platform Engineering",
  promptengineering: "Prompt Engineering",
  featureExperimentation: "Feature Experimentation",
};

/**
 * Resolve a tag ID to a human-readable label.
 * Falls back to the raw ID with a console warning.
 */
function tagLabel(id) {
  if (TAG_LABELS[id]) {
    return TAG_LABELS[id];
  }
  console.warn(`  ⚠ Unknown tag: "${id}" — using raw ID as label`);
  return id;
}

// ---------------------------------------------------------------------------
// Categorization
// ---------------------------------------------------------------------------

/** Web frameworks used to detect "Web Applications" category */
const WEB_FRAMEWORKS = new Set([
  "reactjs", "vuejs", "angular", "blazor", "nextjs",
  "flask", "django", "fastapi", "spring", "quarkus",
  "nestjs", "rubyonrails", "streamlit", "thymeleaf",
  "javaee", "microfrontend",
]);

/** Azure AI service tags that indicate the AI category */
const AI_SERVICES = new Set([
  "openai", "aisearch", "azureai", "aifoundry", "speechservice",
]);

/**
 * Category definitions in priority order.
 * Each template is placed into the first matching category.
 */
const CATEGORIES = [
  {
    id: "mcp",
    title: "MCP servers and AI agents",
    description:
      "Templates for building [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) servers and AI agent orchestration on Azure Container Apps.",
    match: (t) => (t.tags || []).includes("mcp"),
  },
  {
    id: "ai",
    title: "AI and intelligent apps",
    description:
      "Templates for AI-powered applications including RAG, ChatGPT-style experiences, and intelligent agents using Azure OpenAI and other AI services.",
    match: (t) =>
      (t.tags || []).includes("ai") ||
      (t.azureServices || []).some((s) => AI_SERVICES.has(s)),
  },
  {
    id: "dapr",
    title: "Microservices (Dapr)",
    description:
      "Templates demonstrating microservice patterns with [Dapr](https://dapr.io/) on Azure Container Apps, including pub/sub, service invocation, and bindings.",
    match: (t) => (t.tags || []).includes("dapr"),
  },
  {
    id: "quickstarts",
    title: "Quickstarts and samples",
    description:
      "Starter templates and quickstart samples to help you get up and running with Azure Container Apps.",
    match: (t) =>
      /quickstart|hello azd/i.test(t.title),
  },
  {
    id: "webapps",
    title: "Web Applications",
    description:
      "Full-stack and server-side web application templates running on Azure Container Apps.",
    match: (t) =>
      (t.tags || []).includes("webapps") ||
      (t.frameworks || []).some((f) => WEB_FRAMEWORKS.has(f)),
  },
  {
    id: "general",
    title: "General",
    description:
      "Additional Azure Container Apps templates covering infrastructure, DevOps, and other patterns.",
    match: () => true, // catch-all
  },
];

/**
 * Assign a template to its first matching category.
 * @param {object} template
 * @returns {string} category id
 */
function categorize(template) {
  for (const cat of CATEGORIES) {
    if (cat.match(template)) {
      return cat.id;
    }
  }
  return "general";
}

// ---------------------------------------------------------------------------
// Markdown generation
// ---------------------------------------------------------------------------

/**
 * Format a list of tag IDs as a comma-separated label string.
 * @param {string[]} ids
 * @param {Set<string>} [exclude] tag IDs to exclude from output
 * @returns {string}
 */
function formatTags(ids, exclude) {
  if (!ids || ids.length === 0) return "—";
  const filtered = exclude ? ids.filter((id) => !exclude.has(id)) : ids;
  if (filtered.length === 0) return "—";
  return filtered.map(tagLabel).join(", ");
}

/** Escape pipe characters for Markdown table cells */
function escapeCell(text) {
  return (text || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/**
 * Build one Markdown table for a list of templates.
 * @param {object[]} templates sorted array of template objects
 * @returns {string}
 */
function buildTable(templates) {
  const header = [
    "| Template | Author | Source | Language | Azure Services | IaC |",
    "|----------|--------|--------|----------|----------------|-----|",
  ];

  const excludeServices = new Set(["aca"]); // All templates are ACA
  const excludeTags = new Set(["msft", "community", "new", "popular", "aicollection"]);

  const rows = templates.map((t) => {
    const isMsft = (t.tags || []).includes("msft");
    const authorDisplay = isMsft ? `${escapeCell(t.author)} ✓` : escapeCell(t.author);
    const repoLink = `[Repo](${t.source})`;
    const langs = formatTags(t.languages);
    const services = formatTags(t.azureServices, excludeServices);
    const iac = formatTags(t.IaC);

    return `| ${escapeCell(t.title)} | ${authorDisplay} | ${repoLink} | ${langs} | ${services} | ${iac} |`;
  });

  return [...header, ...rows].join("\n");
}

/**
 * Build the full Markdown article.
 * @param {object[]} acaTemplates all ACA-tagged templates
 * @returns {string}
 */
function buildArticle(acaTemplates) {
  // Categorize
  const buckets = {};
  for (const cat of CATEGORIES) {
    buckets[cat.id] = [];
  }
  for (const t of acaTemplates) {
    const catId = categorize(t);
    buckets[catId].push(t);
  }

  // Sort within each bucket alphabetically by title
  for (const catId of Object.keys(buckets)) {
    buckets[catId].sort((a, b) => a.title.localeCompare(b.title));
  }

  // Build date string MM/DD/YYYY
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const yyyy = now.getFullYear();
  const dateStr = `${mm}/${dd}/${yyyy}`;

  const lines = [];

  // Front matter
  lines.push("---");
  lines.push("title: Azure Developer CLI (AZD) templates for Azure Container Apps");
  lines.push("description: Find Microsoft and community-authored Azure Developer CLI (AZD) templates for Azure Container Apps");
  lines.push("services: container-apps");
  lines.push("author: craigshoemaker");
  lines.push("ms.service: azure-container-apps");
  lines.push("ms.topic: conceptual");
  lines.push(`ms.date: ${dateStr}`);
  lines.push("ms.author: cshoe");
  lines.push("ai-usage: ai-generated");
  lines.push("---");
  lines.push("");

  // Title & metadata comment
  lines.push("# Azure Developer CLI (AZD) templates for Azure Container Apps");
  lines.push("");
  lines.push(`<!-- Auto-generated by generate-aca-article.js — do not edit manually -->`);
  lines.push(`<!-- Source: https://azure.github.io/awesome-azd/ -->`);
  lines.push("");

  // Intro
  lines.push("The [Azure Developer CLI (AZD)](https://learn.microsoft.com/azure/developer/azure-developer-cli/overview) streamlines the process of building, deploying, and managing applications on Azure. The following templates help you get started with [Azure Container Apps](https://learn.microsoft.com/azure/container-apps/overview) across a variety of languages, frameworks, and architectural patterns.");
  lines.push("");
  lines.push("Each template is a complete, deployable project you can initialize with a single command:");
  lines.push("");
  lines.push("```bash");
  lines.push("azd init -t <repo-url>");
  lines.push("```");
  lines.push("");
  lines.push(`> Templates marked with **✓** after the author name are Microsoft-authored. All other templates are community-authored.`);
  lines.push("");

  // Overview table
  lines.push("## Overview");
  lines.push("");
  const overviewHeader = [
    "| Category | Microsoft | Community | Total |",
    "|----------|-----------|-----------|-------|",
  ];
  const overviewRows = CATEGORIES
    .filter((cat) => buckets[cat.id].length > 0)
    .map((cat) => {
      const items = buckets[cat.id];
      const msftCount = items.filter((t) => (t.tags || []).includes("msft")).length;
      const communityCount = items.length - msftCount;
      return `| [${cat.title}](#${cat.id === "general" ? "general" : cat.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}) | ${msftCount} | ${communityCount} | ${items.length} |`;
    });

  const totalMsft = acaTemplates.filter((t) => (t.tags || []).includes("msft")).length;
  const totalCommunity = acaTemplates.length - totalMsft;
  overviewRows.push(`| **Total** | **${totalMsft}** | **${totalCommunity}** | **${acaTemplates.length}** |`);

  lines.push([...overviewHeader, ...overviewRows].join("\n"));
  lines.push("");

  // Category sections
  for (const cat of CATEGORIES) {
    const items = buckets[cat.id];
    if (items.length === 0) continue;

    lines.push(`## ${cat.title}`);
    lines.push("");
    lines.push(cat.description);
    lines.push("");
    lines.push(buildTable(items));
    lines.push("");
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const repoRoot = path.resolve(__dirname, "..", "..");
  const templatesPath = path.join(repoRoot, "website", "static", "templates.json");
  const outputPath = path.join(repoRoot, "docs", "container-apps-templates.md");

  console.log("Reading templates.json...");
  const raw = fs.readFileSync(templatesPath, "utf-8");
  const templates = JSON.parse(raw);
  console.log(`  Found ${templates.length} total templates`);

  // Filter for ACA templates
  const acaTemplates = templates.filter(
    (t) => (t.azureServices || []).includes("aca")
  );
  console.log(`  Found ${acaTemplates.length} Azure Container Apps templates`);

  // Generate article
  console.log("Generating article...");
  const article = buildArticle(acaTemplates);

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  fs.writeFileSync(outputPath, article, "utf-8");
  console.log(`  Written to ${path.relative(repoRoot, outputPath)}`);

  // Print category summary
  console.log("\nCategory breakdown:");
  const buckets = {};
  for (const cat of CATEGORIES) {
    buckets[cat.id] = acaTemplates.filter((t) => categorize(t) === cat.id);
  }
  for (const cat of CATEGORIES) {
    const count = buckets[cat.id].length;
    if (count > 0) {
      console.log(`  ${cat.title}: ${count}`);
    }
  }
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
