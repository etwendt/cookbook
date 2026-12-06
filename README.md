# Loretta's Kitchen

The Wendt family cookbook: Loretta Wendt's recipes, live at https://cookbook.ericwendt.com.

- Recipes live in `content/recipes/*.json`, one file per recipe. Home page copy and photos are in `content/site.json`.
- Edit in Pages CMS (https://app.pagescms.org) or directly in GitHub. Netlify rebuilds on every commit.
- `node build.mjs` builds the site into `dist/`. No dependencies.
- Recipe submissions from /share/ arrive as Netlify Forms (with photos) and email etwendt@gmail.com. Nothing posts automatically.
