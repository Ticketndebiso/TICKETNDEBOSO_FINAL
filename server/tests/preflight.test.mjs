// 2.13.0 : le contrôle avant mise en production accepte une configuration saine et refuse chaque erreur dangereuse.
// Autonome : node server/tests/preflight.test.mjs
import { preflight, fromCompose } from '../preflight.mjs';
import { check, finish } from './qa-outils.mjs';

const good = { APP_ENV: 'production', NODE_ENV: 'production', SETUP_CODE: 'Kinshasa-Gombe-2026-code', COOKIE_SECURE: 'true', PUBLIC_URL: 'https://billets.exemple.cd', TRUST_PROXY: 'true', REQUIRE_2FA: 'true', PAYMENT_PROVIDER: 'flexpay', FLEXPAY_ENV: 'live', FLEXPAY_MERCHANT: 'm', FLEXPAY_TOKEN: 't', VERIFICATION: 'off', MYSQL_URL: 'mysql://tnb:UnMotDePasseLongEtUnique1@db:3306/tnb', TNB_DATA_KEY: 'a3f9c1d27b8e4f60915ac2e7d4b8f013a3f9c1d27b8e4f60915ac2e7d4b8f013', BACKUP_DIR: '/b', BACKUP_MIRROR_DIR: '/m' };
let r = preflight(good);
check(r.blocking.length === 0 && r.warnings.length === 3, 'configuration saine (avertissements attendus : VERIFICATION=off, pas de SMS, pas de Google) : prête', r);
r = preflight({ ...good, SMS_PROVIDER: 'webhook', SMS_WEBHOOK_URL: 'https://sms.exemple.cd/send' });
check(r.blocking.length === 0 && r.warnings.length === 2, 'avec un service SMS configuré : l\'avertissement SMS disparaît');
check(preflight({ ...good, PUBLIC_URL: 'https://192.168.1.5' }).warnings.some(w => /adresse privée/.test(w)), 'PUBLIC_URL privée : avertie (les liens SMS ne s\'ouvriraient pas)');
check(preflight({ ...good, GOOGLE_CLIENT_ID: 'faux' }).warnings.some(w => /GOOGLE_CLIENT_ID/.test(w)) && !preflight({ ...good, GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com' }).warnings.some(w => /GOOGLE_CLIENT_ID/.test(w)), 'GOOGLE_CLIENT_ID : forme contrôlée');
const broken = (k, v) => preflight({ ...good, [k]: v }).blocking.length > 0;
for (const [k, v, why] of [['APP_ENV', '', 'mode exploitation absent'], ['SETUP_CODE', 'court', 'code d\'installation faible'], ['SETUP_CODE', 'CHANGEZ-MOI-VITE-SVP', 'code d\'exemple'], ['COOKIE_SECURE', 'false', 'cookies non sécurisés'], ['PUBLIC_URL', 'http://x.cd', 'site en http'], ['TRUST_PROXY', '', 'proxy non déclaré'], ['REQUIRE_2FA', 'false', 'sans double authentification'], ['PAYMENT_PROVIDER', 'simulation', 'paiement simulé'], ['FLEXPAY_ENV', 'sandbox', 'argent fictif'], ['FLEXPAY_TOKEN', '', 'jeton FlexPay absent'], ['MYSQL_URL', '', 'sans base MySQL'], ['MYSQL_URL', 'pas une adresse', 'adresse de base illisible'], ['TNB_DATA_KEY', 'trop-courte', 'clé de chiffrement courte'], ['TNB_DATA_KEY', '', 'clé de chiffrement absente'], ['VERIFICATION', 'console', 'codes affichés dans le journal'], ['VERIFICATION', '', 'SMS et e-mail non configurés']]) {
  check(broken(k, v), `refusé : ${why}`);
}
r = preflight({ ...good, MYSQL_URL: 'mysql://root:court@db:3306/tnb', BACKUP_MIRROR_DIR: '', VERIFICATION: 'off' });
check(r.blocking.length === 0 && r.warnings.length >= 4, `avertissements (root, mot de passe court, pas de copie, comptes non vérifiés) : ${r.warnings.length}`);
check(!JSON.stringify(preflight(good)).includes(good.TNB_DATA_KEY) && !JSON.stringify(preflight(good)).includes('UnMotDePasse'), 'aucun secret n\'apparaît dans le rapport');
// Installation Docker : le fichier .env.production seul est complété comme le fait le compose
const dock = { DOMAINE: 'billets.exemple.cd', SETUP_CODE: good.SETUP_CODE, TNB_DATA_KEY: good.TNB_DATA_KEY, MYSQL_PASSWORD: 'UnMotDePasseLongEtUnique1', PAYMENT_PROVIDER: 'flexpay', FLEXPAY_MERCHANT: 'm', FLEXPAY_TOKEN: 't', VERIFICATION: 'off', BACKUP_MIRROR_DIR: '/m' };
r = preflight(fromCompose(dock));
check(r.blocking.length === 0, 'installation Docker : un .env.production complet est reconnu prêt', r.blocking);
check(preflight(fromCompose({ ...dock, MYSQL_PASSWORD: '' })).blocking.length > 0, 'installation Docker : mot de passe MySQL absent refusé');
check(preflight(fromCompose({ ...dock, DOMAINE: '' })).blocking.length > 0, 'installation Docker : domaine absent refusé');
check(preflight(fromCompose({ ...dock, FLEXPAY_TOKEN: '' })).blocking.length > 0, 'installation Docker : jeton FlexPay absent refusé');
finish('Contrôle avant mise en production (2.13.0)');
