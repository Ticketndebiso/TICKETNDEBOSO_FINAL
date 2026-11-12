// server/anti-copie.mjs — protection contre le moissonnage, l'aspiration de site et l'intégration frauduleuse (3.10.92).
//
// Ce qui est bloqué : les robots d'entraînement et d'assistants IA, les aspirateurs de sites et les clients de script non
// identifiés (sur les pages et fichiers du site, jamais sur la supervision `/api/health`), l'intégration du site dans une page
// tierce (cadre, objet) et le chargement de nos scripts / feuilles de style depuis un autre site.
// Limite à connaître : un navigateur doit recevoir le code de l'interface pour l'afficher ; on ne peut donc pas le rendre
// invisible à un humain équipé d'un navigateur. Ce qui protège réellement l'entreprise, c'est que la logique, les données et les
// règles de prix sont côté serveur, derrière authentification, signatures et limites de débit.

/** Robots d'IA et d'entraînement de modèles (déclarent leur identité : le filtre arrête ceux qui jouent le jeu). */
const AI_BOTS = ['GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-Web', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai', 'CCBot', 'PerplexityBot', 'Perplexity-User', 'Bytespider', 'TikTokSpider', 'Amazonbot', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot', 'Omgilibot', 'Omgili', 'ImagesiftBot', 'YouBot', 'Meta-ExternalAgent', 'Meta-ExternalFetcher', 'FacebookBot', 'Applebot-Extended', 'Google-Extended', 'GoogleOther', 'GoogleAgent-Mariner', 'DuckAssistBot', 'MistralAI-User', 'PanguBot', 'Timpibot', 'VelenPublicWebCrawler', 'Webzio', 'Kangaroo Bot', 'ICC-Crawler', 'AI2Bot', 'Ai2Bot-Dolma', 'Scrapy', 'SemrushBot', 'AhrefsBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'PetalBot', 'BLEXBot', 'Barkrowler', 'serpstatbot', 'SeznamBot', 'Sogou', 'ZoominfoBot'];
/** Aspirateurs de sites et outils de copie. */
const COPIERS = ['HTTrack', 'WebCopier', 'WebZIP', 'WebStripper', 'SiteSucker', 'Teleport', 'Offline Explorer', 'Website Extractor', 'Wget/', 'curl/', 'python-requests', 'python-urllib', 'aiohttp', 'httpx', 'Go-http-client', 'libwww-perl', 'Apache-HttpClient', 'okhttp-scrape', 'node-fetch', 'axios', 'got (', 'HeadlessChrome', 'PhantomJS', 'Playwright', 'Puppeteer', 'Selenium', 'Nutch', 'Jsoup'];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const AI_RE = new RegExp(AI_BOTS.map(esc).join('|'), 'i');
const COPY_RE = new RegExp(COPIERS.map(esc).join('|'), 'i');

/** Fichier robots.txt : interdit explicitement chaque robot d'IA, et les pages privées à tous les robots. */
export const robotsTxt = () => [
  '# Ticket Nde Biso — l\'exploration par des robots d\'IA ou d\'aspiration est interdite.',
  ...AI_BOTS.filter(b => !/ |\(/.test(b)).flatMap(b => [`User-agent: ${b}`, 'Disallow: /', '']),
  'User-agent: *',
  'Disallow: /api/',
  'Disallow: /rsvp',
  'Disallow: /invitations',
  'Disallow: /verifier',
  'Disallow: /assets/',
  '',
].join('\n');

/** Pages privées : jamais indexées ni archivées (liens personnels, réponses des invités). */
const PRIVATE = /^\/(api\/|rsvp|invitations|verifier)/;
export const robotsHeader = pathname => (PRIVATE.test(pathname) ? 'noindex, nofollow, noarchive, nosnippet, noai, noimageai' : 'noai, noimageai');

/**
 * Décide si une requête doit être refusée. `headers` = req.headers (noms en minuscules). Renvoie une raison (texte court,
 * pour le journal) ou null.
 */
export function blockReason(headers, pathname, method = 'GET') {
  if (pathname === '/robots.txt' || pathname === '/api/health') return null; // lisibles par tous (règles, supervision)
  const ua = String(headers['user-agent'] || '');
  if (AI_RE.test(ua)) return 'robot d\'IA ou d\'indexation interdit';
  const isApi = pathname.startsWith('/api/');
  if (!isApi) {
    if (COPY_RE.test(ua)) return 'outil d\'aspiration ou de script';
    if (!ua.trim() && method === 'GET') return 'client sans identité';
  }
  // Intégration du site dans une page tierce (cadre, objet) : refusée même si le navigateur ignorait nos en-têtes.
  const dest = String(headers['sec-fetch-dest'] || ''), site = String(headers['sec-fetch-site'] || '');
  if (['iframe', 'frame', 'embed', 'object'].includes(dest) && site && !['same-origin', 'none'].includes(site)) return 'intégration dans un site tiers';
  // Scripts, styles et polices de l'interface chargés depuis un autre site.
  if (pathname.startsWith('/assets/') && site === 'cross-site' && ['script', 'style', 'font', 'worker', 'sharedworker'].includes(dest)) return 'ressource chargée depuis un autre site';
  return null;
}
