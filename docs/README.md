# ACA Template Catalog — Maintenance Guide

This folder contains an auto-generated Markdown article that catalogs all Azure Container Apps (ACA) templates from the [awesome-azd](https://azure.github.io/awesome-azd/) gallery.

## Files

| File | Description |
|------|-------------|
| `container-apps-templates.md` | The generated article (Azure docs format) |
| `../.github/scripts/generate-aca-article.js` | The Node.js generation script |
| `../.github/workflows/generate-aca-article.yml` | GitHub Action that runs the script weekly |

## How it works

1. The script reads `website/static/templates.json` (the source of truth for the awesome-azd gallery)
2. Filters templates where `azureServices` contains `"aca"`
3. Categorizes each template into exactly one use-case category using a priority hierarchy
4. Generates a Markdown article with per-category tables and an overview summary
5. Writes the result to `docs/container-apps-templates.md`

### Categorization priority

Each template is placed in the **first** category it matches:

| Priority | Category | Rule |
|----------|----------|------|
| 1 | MCP servers and AI agents | Template has `"mcp"` tag |
| 2 | AI and intelligent apps | Template has `"ai"` tag, or uses AI Azure services (`openai`, `aisearch`, `azureai`, `aifoundry`, `speechservice`) |
| 3 | Microservices (Dapr) | Template has `"dapr"` tag |
| 4 | Quickstarts and samples | Title contains "Quickstart" or "Hello" |
| 5 | Web Applications | Template uses a web framework or has `"webapps"` tag |
| 6 | General | Everything else |

## Running manually

From the repo root:

```bash
node .github/scripts/generate-aca-article.js
```

No dependencies beyond Node.js 18+ are required — the script only uses built-in `fs` and `path` modules.

## Automated schedule

The GitHub Action (`.github/workflows/generate-aca-article.yml`) runs:

- **Weekly** on Mondays at 9:00 AM UTC
- **On-demand** via `workflow_dispatch` (Actions → "Generate ACA Template Article" → Run workflow)

Each run:

1. Checks out the repo
2. Pulls latest changes from upstream `Azure/awesome-azd` main
3. Runs the generation script
4. If the article changed, commits and pushes automatically

## Maintenance tasks

### When new tags are added to `tags.tsx`

The script has a `TAG_LABELS` map that converts tag IDs (like `dotnetCsharp`) to display labels (like `.NET/C#`). If a new tag is added to `website/src/data/tags.tsx` and used by an ACA template, the script will:

- Print a warning: `⚠ Unknown tag: "newtag" — using raw ID as label`
- Fall back to displaying the raw tag ID in the article

**To fix:** Add the new tag to the `TAG_LABELS` object in `.github/scripts/generate-aca-article.js`.

### When categories need updating

To add, remove, or reorder categories, edit the `CATEGORIES` array in the script. Each category has:

- `id` — Internal identifier
- `title` — Heading displayed in the article
- `description` — Paragraph shown below each heading
- `match(template)` — Function that returns `true` if a template belongs in this category

Categories are evaluated in order — the first match wins. The last category should always be a catch-all (`match: () => true`).

### When the front matter needs changes

The front matter (title, author, ms.service, etc.) is hardcoded in the `buildArticle()` function. The `ms.date` field is automatically updated to the current date on each run.

### Verifying the output

After running the script, you can spot-check:

```bash
# Count total templates in the article (should match the script's console output)
grep -c "^\| .* \| \[Repo\]" docs/container-apps-templates.md

# Check for unknown tag warnings
node .github/scripts/generate-aca-article.js 2>&1 | grep "Unknown tag"
```

## Article format

The generated article follows [Microsoft Learn](https://learn.microsoft.com) conventions:

- YAML front matter with `ms.service`, `ms.topic`, `ms.date`, `ai-usage` fields
- Overview table with Microsoft vs. Community counts per category
- Per-category tables with columns: Template, Author, Source, Language, Azure Services, IaC
- Microsoft-authored templates are marked with **✓** after the author name
- Templates are sorted alphabetically within each category
