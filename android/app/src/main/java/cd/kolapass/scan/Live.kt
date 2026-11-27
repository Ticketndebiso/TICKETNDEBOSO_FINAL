package cd.kolapass.scan

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.IOException
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * 3.10.93 : flux temps réel des entrées (Server-Sent Events). Dès qu'un autre portique accepte un billet, le serveur le
 * signale ici en quelques millisecondes : ce téléphone refuse aussitôt une copie du même billet, sans attendre la
 * synchronisation périodique. Le serveur reste l'autorité : si le flux est coupé, tout continue comme avant (synchronisation
 * toutes les N secondes), et le flux se reconnecte seul.
 */
object Live {
    /** Flux ouvert en ce moment : la liste locale est à jour à la seconde près. */
    @Volatile var connected = false
        private set

    /**
     * Boucle de connexion (ne revient jamais, sauf annulation). `onChange` : une entrée a été reçue ou l'état du flux a changé.
     * `onReady(reconnect)` : flux (ré)ouvert ; `reconnect` vrai si des entrées ont pu être manquées (à rattraper par une synchronisation).
     */
    suspend fun run(store: Store, onChange: () -> Unit, onReady: (Boolean) -> Unit) {
        var backoff = 1000L
        var first = true
        try {
            while (currentCoroutineContext().isActive) {
                try {
                    connectOnce(store, onChange) {
                        onReady(!first)
                        first = false
                        backoff = 1000L
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    // réseau coupé, serveur redémarré, session expirée : on réessaie (la synchronisation périodique prend le relais)
                }
                if (connected) { connected = false; onChange() }
                delay(backoff)
                backoff = minOf(backoff * 2, 10_000L)
            }
        } finally {
            connected = false
        }
    }

    @Throws(IOException::class)
    private suspend fun connectOnce(store: Store, onChange: () -> Unit, onReady: () -> Unit) {
        val base = store.serverUrl.trimEnd('/')
        if (base.isBlank()) throw IOException("Adresse du serveur non configurée")
        val conn = (URL("$base/api/scan/stream").openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8000
            readTimeout = 45_000 // le serveur envoie un battement toutes les 15 s
            useCaches = false
            instanceFollowRedirects = false
            setRequestProperty("Accept", "text/event-stream")
            setRequestProperty("Accept-Encoding", "identity")
            setRequestProperty("Cache-Control", "no-cache")
            setRequestProperty("X-Requested-With", "kolapass")
            setRequestProperty("User-Agent", "TicketNdeBiso/Android")
            store.cookie?.let { setRequestProperty("Cookie", "kp_session=$it") }
        }
        coroutineScope {
            // À l'annulation (écran fermé), la connexion est coupée : la lecture bloquée s'arrête aussitôt.
            val watcher = launch { try { awaitCancellation() } finally { runCatching { conn.disconnect() } } }
            try {
                withContext(Dispatchers.IO) {
                    val code = conn.responseCode
                    if (code != 200) throw IOException("Flux refusé ($code)")
                    BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { r ->
                        while (true) {
                            val line = r.readLine() ?: break
                            if (!line.startsWith("data: ")) continue
                            val o = runCatching { JSONObject(line.substring(6)) }.getOrNull() ?: continue
                            when (o.optString("t")) {
                                "ready" -> { connected = true; onReady(); onChange() }
                                "in" -> if (store.markRemoteUsed(o.optString("c"), o.optString("k"), o.optString("at"), o.optString("g"))) onChange()
                            }
                        }
                    }
                }
            } finally {
                watcher.cancel()
                runCatching { conn.disconnect() }
            }
        }
    }
}
