// 2.10.2 : logo de la marque ajouté par l'administrateur (Administration → Personnalisation).
// Autonome : node server/tests/logo.test.mjs
import { bootApp, check, client, finish, verifiedOrganizer } from './qa-outils.mjs';

const ctx = await bootApp();
const { admin, team, store, B } = ctx;
// PNG 1 × 1 valide
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const dataUrl = `data:image/png;base64,${png}`;

let r = await client(B)('GET', '/api/public/status');
check(r.status === 200 && r.json.brand.logoUrl === '', 'sans logo : logoUrl vide (le sigle est affiché)');
const A = await verifiedOrganizer(ctx);
r = await A.c('PUT', '/api/settings/logo', { dataUrl });
check(r.status === 403, 'un organisateur ne peut pas changer le logo');
r = await team.finance('PUT', '/api/settings/logo', { dataUrl });
check(r.status === 403, 'l\'Admin financier ne peut pas changer le logo');
r = await admin('PUT', '/api/settings/logo', { dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' });
check(r.status === 400, 'fichier qui n\'est pas une image : refusé');
r = await admin('PUT', '/api/settings/logo', { dataUrl: `data:image/png;base64,${Buffer.from('<html>pas une image</html>').toString('base64')}` });
check(r.status === 400, 'faux PNG (page HTML renommée) : refusé');
r = await admin('PUT', '/api/settings/logo', { dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from(png, 'base64'), Buffer.alloc(310 * 1024)]).toString('base64')}` });
check(r.status === 413, 'logo de plus de 300 Ko : refusé', r.json);
r = await admin('PUT', '/api/settings/logo', { dataUrl });
check(r.status === 200 && /^\/api\/public\/media\/img-[a-f0-9]{24}$/.test(r.json.brand.logoUrl), 'logo enregistré par l\'administrateur', r.json);
const url1 = r.json.brand.logoUrl;
const img = await fetch(B + url1);
check(img.status === 200 && img.headers.get('content-type') === 'image/png' && (await img.arrayBuffer()).byteLength === Buffer.from(png, 'base64').length, 'logo servi publiquement (image PNG)');
r = await client(B)('GET', '/api/public/status');
check(r.json.brand.logoUrl === url1, 'page de connexion : logo annoncé');
r = await admin('GET', '/api/state');
check(r.json.settings.logoUrl === url1 && !JSON.stringify(r.json).includes(png), 'état de l\'application : adresse du logo, jamais l\'image elle-même');
r = await admin('PUT', '/api/settings/logo', { dataUrl });
const url2 = r.json.brand.logoUrl;
check(url2 !== url1 && (await fetch(B + url1)).status === 404 && store.read().media.filter(m => m.brandLogo).length === 1, 'nouveau logo : nouvelle adresse, l\'ancien est supprimé');
r = await admin('PUT', '/api/settings', { logoImageId: 'img-000000000000000000000000' });
check(store.read().settings.logoImageId === url2.split('/').pop(), 'le logo ne se change pas par les paramètres généraux');
r = await admin('PUT', '/api/settings/logo', { remove: true });
check(r.status === 200 && r.json.brand.logoUrl === '' && (await fetch(B + url2)).status === 404, 'logo retiré : retour au sigle');
check(store.read().audit.some(a => a.action === 'Logo de la marque') && store.read().audit.some(a => a.action === 'Logo retiré'), 'ajout et retrait du logo tracés au journal');

ctx.srv.close();
finish('Logo de la marque (2.10.2)');
