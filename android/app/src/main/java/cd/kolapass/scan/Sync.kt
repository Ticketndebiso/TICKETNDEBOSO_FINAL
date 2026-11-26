package cd.kolapass.scan

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

/**
 * Synchronisation partagée par tous les écrans : envoi des scans faits hors ligne, puis mise à jour de la liste
 * des billets (seulement si la base a changé : `since`), puis résumé des scans. Un seul passage à la fois.
 */
object Sync {
    private val lock = Mutex()

    /** `code` : dernier code HTTP utile (401 : session expirée ; 403 : mot de passe ou double authentification à régler). */
    class Result(val code: Int, val updated: Boolean, val rejected: Int)

    /** null : une synchronisation est déjà en cours. Lève IOException si le serveur est injoignable ou en panne. */
    @Throws(IOException::class)
    suspend fun run(store: Store, api: Api): Result? {
        if (!lock.tryLock()) return null
        try {
            var rejected = 0
            val queue = store.queue()
            if (queue.length() > 0) {
                val res = withContext(Dispatchers.IO) { api.call("POST", "/api/scan/sync", JSONObject().put("scans", queue)) }
                if (res.code == 401) return Result(401, false, 0)
                if (res.code >= 500) throw IOException("Serveur indisponible (${res.code})") // scans gardés en attente
                if (res.ok) {
                    store.dropQueued(queue.length())
                    val results = res.body.optJSONObject("result")?.optJSONArray("results") ?: JSONArray()
                    for (i in 0 until results.length()) {
                        val o = results.optJSONObject(i)?.optString("outcome")
                        if (o != "valid_entry" && o != "already_synced") rejected++
                    }
                }
            }
            val since = store.stateVersion
            // Téléchargement, lecture et enregistrement de la liste : hors du fil d'affichage.
            val (code, updated) = withContext(Dispatchers.IO) {
                val q = listOfNotNull(if (since > 0) "since=$since" else null, if (store.listScope == "premium") "liste=premium" else null)
                val res = api.call("GET", "/api/state" + if (q.isEmpty()) "" else "?" + q.joinToString("&"), timeoutMs = 30_000)
                val fresh = res.ok && !res.body.optBoolean("unchanged")
                if (fresh) store.saveState(res.body)
                else if (res.ok) store.lastSyncAt = System.currentTimeMillis()
                res.code to fresh
            }
            if (code == 401 || code == 403) return Result(code, false, rejected)
            if (code >= 500) throw IOException("Serveur indisponible ($code)")
            if (updated && store.queue().length() == 0) store.clearUsedLocally()
            return Result(code, updated, rejected)
        } finally {
            lock.unlock()
        }
    }

    /** Résumé (scannés, non scannés, coût) d'un événement ou de tous (`eventId` vide) ; gardé pour l'affichage hors ligne. */
    suspend fun summary(store: Store, api: Api, eventId: String): JSONObject? {
        return runCatching {
            withContext(Dispatchers.IO) {
                val res = api.call("GET", "/api/scan/summary" + if (eventId.isBlank()) "" else "?eventId=$eventId", timeoutMs = 10_000)
                if (!res.ok) return@withContext null
                val r = res.body.optJSONObject("result") ?: return@withContext null
                store.saveSummary(eventId, r)
                r
            }
        }.getOrNull() ?: store.summary(eventId)
    }
}
