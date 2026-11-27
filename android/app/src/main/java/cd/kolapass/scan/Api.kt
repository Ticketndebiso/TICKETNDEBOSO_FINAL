package cd.kolapass.scan

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Réponse HTTP du serveur Ticket Nde Biso. */
data class ApiResponse(val code: Int, val body: JSONObject) {
    val ok get() = code in 200..299
    val error: String get() = body.optString("error").ifBlank { "Erreur serveur ($code)" }
}

/**
 * Client minimal de l'API Ticket Nde Biso (aucune dépendance) : cookie de session conservé
 * dans les préférences, en-tête anti-CSRF ajouté à chaque requête.
 * Les appels sont bloquants : à lancer sur Dispatchers.IO.
 */
class Api(private val store: Store) {

    @Throws(IOException::class)
    fun call(method: String, path: String, body: JSONObject? = null, timeoutMs: Int = 8000): ApiResponse {
        val base = store.serverUrl.trimEnd('/')
        if (base.isBlank()) throw IOException("Adresse du serveur non configurée")
        val conn = (URL(base + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = minOf(timeoutMs, 8000)
            readTimeout = timeoutMs
            useCaches = false
            instanceFollowRedirects = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("X-Requested-With", "kolapass")
            setRequestProperty("User-Agent", "TicketNdeBiso/Android")
            store.cookie?.let { setRequestProperty("Cookie", "kp_session=$it") }
        }
        var done = false
        try {
            if (body != null) {
                val bytes = body.toString().toByteArray(Charsets.UTF_8)
                conn.doOutput = true
                conn.setFixedLengthStreamingMode(bytes.size) // envoi direct, sans mise en mémoire ni transfert fragmenté
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conn.outputStream.use { it.write(bytes) }
            }
            val code = conn.responseCode
            conn.headerFields["Set-Cookie"]?.forEach { header ->
                val m = Regex("^kp_session=([^;]*)").find(header.trim())
                if (m != null) store.cookie = m.groupValues[1].ifBlank { null }
            }
            val stream = if (code >= 400) conn.errorStream else conn.inputStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
            val json = try {
                if (text.isBlank()) JSONObject() else JSONObject(text)
            } catch (e: Exception) {
                if (code in 300..399) JSONObject().put("error", "Redirection : vérifiez l'adresse (https:// ?)")
                else JSONObject().put("error", "Réponse inattendue : est-ce bien un serveur Ticket Nde Biso ?")
            }
            done = true
            return ApiResponse(code, json)
        } finally {
            // 3.10.93 : la connexion sécurisée est GARDÉE ouverte entre deux appels (réponse lue en entier) : le scan suivant
            // ne refait ni la connexion TCP ni la négociation TLS (plusieurs centaines de ms sur le réseau mobile).
            // Seule une connexion en erreur est fermée.
            if (!done) runCatching { conn.disconnect() }
        }
    }
}
