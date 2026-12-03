#!/bin/sh
# Builds the single-file review page from the design library sources.
cd "$(dirname "$0")/.."
{
  echo '<title>Ontario Money Design</title>'
  echo '<meta name="claude:viewport-fit-sides" content="cover">'
  echo '<meta name="description" content="How much of your salary you keep in Ontario, worked out live with 2026 rates.">'
  echo '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
  echo '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Public+Sans:wght@400;600;700&family=Schibsted+Grotesk:wght@600;700;800&display=swap">'
  echo '<style>'; cat tokens.css components.css mockup/review.css; echo '</style>'
  cat mockup/page.html
  echo '<script>'; cat mockup/app.js; echo '</script>'
} > mockup/ontario-money-design.html
