package cd.kolapass.scan

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Synchronisation partagée par tous les écrans : envoi des scans faits hors ligne ou à confirmer, puis mise à jour de la
 * liste des billets (seulement si la base a changé : `since`), puis résumé des scans. Un seul passage à la fois.
 *
 * 3.10.93 : l'envoi des scans (`flushQueue`) est séparé du reste : un scan accepté sur la liste locale part vers le serveur
 * aussitôt, même pendant le téléchargement d'une grosse liste.
 */
object Sync {
    private val lock = Mutex()
    private val sendLock = Mutex()

    /** Refus du serveur (billet déjà entré ailleurs, bloqué…) à montrer à l'agent : vidée par `takeAlerts`. */
    private val alerts = ConcurrentLinkedQueue<JSONObject>()

    /** `code` : dernier code HTTP utile (401 : session expirée ; 403 : mot de passe ou double authentification à régler). */
    class Result(val code: Int, val updated: Boolean, val rejected: Int)

    /** Envoi de la file : code HTTP, nombre de scans envoyés, refus. */
    class Flush(val code: Int, val sent: Int, val refused: Int)

    /** Refus du serveur arrivés depuis le dernier appel (détails : motif, porteur, premier passage). */
    fun takeAlerts(): List<JSONObject> {
        val out = ArrayList<JSONObject>()
        while (true) out.add(alerts.poll() ?: break)
        return out
    }

    /**
     * Envoie les scans en attente au serveur (un seul envoi à la fois ; les scans ajoutés pendant l'envoi partent au suivant).
     * Lève IOException si le serveur est injoignable ou en panne : les scans restent en attente.
     */
    @Throws(IOException::class)
    suspend fun flushQueue(store: Store, api: Api): Flush = sendLock.withLock {
        val queue = store.queue()
        if (queue.length() == 0) return@withLock Flush(200, 0, 0)
        val res = withContext(Dispatchers.IO) { api.call("POST", "/api/scan/sync", JSONObject().put("scans", queue), timeoutMs = 6000) }
        if (res.code == 401 || res.code == 403) return@withLock Flush(res.code, 0, 0)
        if (res.code >= 500) throw IOException("Serveur indisponible (${res.code})") // scans gardés en attente
        var refused = 0
        if (res.ok) {
            store.dropQueued(queue.length())
            val results = res.body.optJSONObject("result")?.optJSONArray("results") ?: JSONArray()
            for (i in 0 until results.length()) {
                val o = results.optJSONObject(i) ?: continue
                val out = o.optString("outcome")
                if (out != "valid_entry" && out != "already_synced") { refused++; alerts.add(o) }
            }
        }
        Flush(res.code, queue.length(), refused)
    }

    /** null : une synchronisation est déjà en cours. Lève IOException si le serveur est injoignable ou en panne. */
    @Throws(IOException::class)
    suspend fun run(store: Store, api: Api): Result? {
        if (!lock.tryLock()) return null
        try {
            val f = flushQueue(store, api)
            if (f.code == 401 || f.code == 403) return Result(f.code, false, 0)
            val rejected = f.refused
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
            if (updated && store.queueSize() == 0) store.clearUsedLocally()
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
