// 3.10.93 : insertion en tête différée du journal des scans (tracking.mjs) — ordre, lectures, annulation, coupe, enregistrement.
// Autonome : node server/tests/tracking-differe.test.mjs
import { createTracker } from '../tracking.mjs';
import { check, finish, sleep } from './qa-outils.mjs';

const COLL = { logs: { key: 'id', dir: 'front', deferFront: true }, passes: { key: 'id', dir: 'front' } };
const mk = n => ({ logs: Array.from({ length: n }, (_, i) => ({ id: `l${n - i}` })), passes: [], version: 1 });
let dirtyCalls = 0;
const db = mk(5);
const t = createTracker(db, COLL, { onDirty: () => { dirtyCalls++; } });
const ids = a => [...a].map(x => x.id).join(',');

// 1. Insertions successives : lecture directe de la base = liste complète et dans l'ordre (le plus récent d'abord)
t.begin(); t.root.logs.unshift({ id: 'a' }); t.commit();
t.begin(); t.root.logs.unshift({ id: 'b' }); t.root.logs.unshift({ id: 'c' }, { id: 'd' }); t.commit();
check(ids(db.logs) === 'c,d,b,a,l5,l4,l3,l2,l1', 'lecture directe : liste complète, plus récent en tête', ids(db.logs));
check(db.logs.length === 9, 'longueur directe exacte', db.logs.length);

// 2. Lecture par le proxy dans une transaction : length sans vider, find/filter/index voient les éléments en attente
t.begin();
t.root.logs.unshift({ id: 'e' });
check(t.root.logs.length === 10, 'proxy : longueur inclut l\'élément en attente');
check(t.root.logs[0].id === 'e' && t.root.logs.find(x => x.id === 'e')?.id === 'e' && t.root.logs.filter(x => x.id === 'e').length === 1, 'proxy : index / find / filter voient l\'élément en attente');
check(ids(t.root.logs.slice(0, 3)) === 'e,c,d', 'proxy : slice dans l\'ordre', ids(t.root.logs.slice(0, 3)));
t.commit();

// 3. Annulation (rollback) d'une insertion encore en attente, puis d'une insertion déjà placée
const before = ids(db.logs);
t.begin(); t.root.logs.unshift({ id: 'x1' }, { id: 'x2' }); t.rollback();
check(ids(db.logs) === before, 'rollback d\'une insertion en attente : liste inchangée', ids(db.logs));
t.begin(); t.root.logs.unshift({ id: 'y1' }); void db.logs.length; /* lecture directe : place l'élément */ void ids(db.logs); t.rollback();
check(ids(db.logs) === before, 'rollback après placement : liste inchangée', ids(db.logs));

// 4. Coupe par la fin (plafond du journal) avec des éléments en attente
t.begin(); t.root.logs.unshift({ id: 'f' }); t.root.logs.length = 4; t.commit();
check(ids(db.logs) === 'f,e,c,d', 'coupe à 4 : les plus anciens partent, les récents restent', ids(db.logs));
t.begin(); t.root.logs.unshift({ id: 'g' }); t.root.logs.length = 4; t.rollback();
check(ids(db.logs) === 'f,e,c,d', 'rollback d\'une coupe avec élément en attente', ids(db.logs));

// 5. Enregistrement : take() donne les ajouts dans l'ordre de la liste, sans dépendre de la position physique
t.take();
t.begin(); t.root.logs.unshift({ id: 'h1' }); t.root.logs.unshift({ id: 'h2' }); t.commit();
const d1 = t.take();
check(ids(d1.added.logs || []) === 'h2,h1', 'take : ajouts dans l\'ordre de la liste (plus récent d\'abord)', ids(d1.added.logs || []));
check(!d1.rebuild.logs, 'take : pas de réécriture complète');
check(ids(db.logs).startsWith('h2,h1,f'), 'lecture après take : ordre correct', ids(db.logs));

// 6. Remplacement complet de la base (restauration) : l'insertion différée reste active et correcte
t.begin(); for (const k of Object.keys(t.root)) delete t.root[k]; Object.assign(t.root, { logs: [{ id: 'r1' }], passes: [], version: 9 }); t.commit();
t.begin(); t.root.logs.unshift({ id: 'r2' }); t.commit();
check(ids(db.logs) === 'r2,r1', 'après remplacement : insertion et lecture correctes', ids(db.logs));

// 7. Minuteur : les éléments en attente sont placés sans lecture (20 ms)
t.begin(); t.root.logs.unshift({ id: 'r3' }); t.commit();
await sleep(60);
check(JSON.stringify(db).includes('"r3"') && ids(db.logs) === 'r3,r2,r1', 'minuteur 20 ms : liste complète', ids(db.logs));

// 8. Gros lot (au-delà de la pile d'appels) et ordre conservé
const big = Array.from({ length: 12000 }, (_, i) => ({ id: `B${i}` }));
t.begin(); t.root.logs.unshift(...big.slice(0, 9000)); t.root.logs.unshift(...big.slice(9000)); t.commit();
check(db.logs.length === 12003 && db.logs[0].id === 'B9000' && db.logs[3000].id === 'B0', 'gros lots : ordre conservé', [db.logs[0].id, db.logs[3000].id]);

// 9. Performance : insertion différée dans un journal de 100 000 lignes
const bigDb = mk(100000);
const bt = createTracker(bigDb, COLL, { onDirty() {} });
let t0 = performance.now();
for (let i = 0; i < 2000; i++) { bt.begin(); bt.root.logs.unshift({ id: `n${i}` }); bt.commit(); bt.take(); }
const per = (performance.now() - t0) / 2000;
console.log(`  (insertion + enregistrement d'un scan sur 100 000 lignes : ${(per * 1000).toFixed(1)} µs)`);
check(per < 0.1, `insertion en tête sur 100 000 lignes : moins de 100 µs par scan (${(per * 1000).toFixed(1)} µs)`);
check(bigDb.logs.length === 102000 && bigDb.logs[0].id === 'n1999', 'journal de 100 000 lignes : contenu et ordre exacts');

finish('Insertion différée du journal');
