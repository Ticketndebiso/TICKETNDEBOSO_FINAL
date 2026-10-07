package cd.kolapass.scan

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Billet tel que l'agent le reçoit (sans téléphone, montant ni signature). */
data class CachedPass(
    val code: String,
    val eventId: String,
    val holderName: String,
    val tierName: String,
    val status: String,
    val eventTitle: String,
)

/**
 * Préférences et cache local : session, choix événement/porte, dernière liste de billets reçue
 * (pour le contrôle hors connexion, gardée dans un fichier à part et en mémoire) et file des
 * scans à synchroniser. Le gros état ne doit être lu/écrit que hors du fil d'affichage (load/saveState).
 */
class Store(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("kolapass", Context.MODE_PRIVATE)
    private val stateFile = File(context.applicationContext.filesDir, "state.json")

    init {
        // Ancienne version : l'état était dans les préférences (lent) → on le retire.
        if (prefs.contains("state")) prefs.edit().remove("state").apply()
    }

    var serverUrl: String
        get() = prefs.getString("server", "") ?: ""
        set(v) = prefs.edit().putString("server", v).apply()

    var cookie: String?
        get() = prefs.getString("cookie", null)
        set(v) = prefs.edit().putString("cookie", v).apply()

    var lastLogin: String
        get() = prefs.getString("login", "") ?: ""
        set(v) = prefs.edit().putString("login", v).apply()

    var userJson: String?
        get() = prefs.getString("user", null)
        set(v) = prefs.edit().putString("user", v).apply()

    var eventId: String
        get() = prefs.getString("eventId", "") ?: ""
        set(v) = prefs.edit().putString("eventId", v).apply()

    var gate: String
        get() = prefs.getString("gate", "") ?: ""
        set(v) = prefs.edit().putString("gate", v).apply()

    var stateVersion: Long
        get() = prefs.getLong("version", 0)
        set(v) = prefs.edit().putLong("version", v).apply()

    // ----- État (événements, portes, billets) -----
    @Volatile private var cached: JSONObject? = null
    @Volatile private var passIndex: Map<String, CachedPass> = emptyMap()

    val hasState: Boolean get() = cached != null || stateFile.exists()

    /** Charge l'état depuis le fichier (à appeler hors du fil d'affichage). */
    fun load() {
        if (cached != null || !stateFile.exists()) return
        val json = runCatching { JSONObject(stateFile.readText(Charsets.UTF_8)) }.getOrNull() ?: return
        index(json)
    }

    /** Enregistre un nouvel état (à appeler hors du fil d'affichage). */
    fun saveState(json: JSONObject) {
        val tmp = File(stateFile.path + ".tmp")
        tmp.writeText(json.toString(), Charsets.UTF_8)
        tmp.renameTo(stateFile)
        index(json)
        stateVersion = json.optLong("version", 0)
    }

    private fun index(json: JSONObject) {
        val map = HashMap<String, CachedPass>()
        val arr = json.optJSONArray("passes") ?: JSONArray()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            val code = p.optString("passCode").uppercase()
            if (code.isBlank()) continue
            map[code] = CachedPass(code, p.optString("eventId"), p.optString("holderName"), p.optString("tierName"), p.optString("status"), p.optString("eventTitle"))
        }
        passIndex = map
        cached = json
    }

    fun passes(): Map<String, CachedPass> = passIndex

    fun state(): JSONObject? = cached

    // ----- File hors connexion -----
    fun queue(): JSONArray = runCatching { JSONArray(prefs.getString("queue", "[]")) }.getOrDefault(JSONArray())

    fun enqueue(code: String, gate: String, timestamp: String) {
        val q = queue()
        q.put(JSONObject().put("passCode", code).put("gate", gate).put("timestamp", timestamp))
        prefs.edit().putString("queue", q.toString()).apply()
        markUsedLocally(code)
    }

    /** Retire les n premiers éléments (synchronisés avec succès). */
    fun dropQueued(n: Int) {
        val q = queue()
        val rest = JSONArray()
        for (i in n until q.length()) rest.put(q.get(i))
        prefs.edit().putString("queue", rest.toString()).apply()
    }

    fun usedLocally(): Set<String> = prefs.getStringSet("usedLocal", emptySet()) ?: emptySet()

    private fun markUsedLocally(code: String) {
        prefs.edit().putStringSet("usedLocal", usedLocally() + code).apply()
    }

    fun clearUsedLocally() = prefs.edit().remove("usedLocal").apply()

    /** Déconnexion : on garde l'adresse du serveur, l'identifiant et la file non envoyée. */
    fun logout() {
        val keepQueue = queue().length() > 0
        prefs.edit().apply {
            remove("cookie"); remove("user"); remove("version")
            if (!keepQueue) remove("usedLocal")
        }.apply()
        stateFile.delete()
        cached = null
        passIndex = emptyMap()
    }
}
