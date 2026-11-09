package cd.kolapass.scan

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest

/**
 * Billet tel que l'agent le reçoit : ni téléphone, ni montant, ni signature, ni code complet.
 * `code` est le code abrégé (« E01-•••••••567 ») pour l'affichage ; `key` est l'empreinte de la signature
 * du QR (contrôle hors ligne). Pour un administrateur ou un organisateur, `code` est le code complet et
 * `key` est vide.
 */
data class CachedPass(
    val code: String,
    val key: String,
    val eventId: String,
    val holderName: String,
    val tierName: String,
    val status: String,
    val eventTitle: String,
    /** 2.9.5 : portique du lot (contrôle hors ligne autorisé) ; vide sinon. */
    val gate: String = "",
    /** 3.0.0 : invitation d'hôte (fenêtre d'entrée), date de l'événement, réponse de l'invité. */
    val invitation: Boolean = false,
    val eventDate: String = "",
    val declined: Boolean = false,
) {
    /** Identifiant local unique (empreinte, ou code complet si pas d'empreinte). */
    val uid: String get() = key.ifBlank { code }
}

/** Même calcul que le serveur (offlineKeyOf dans server/kolapass.mjs). */
fun offlineKeyOf(sig: String): String {
    val clean = sig.removePrefix("HMAC-SHA256:").lowercase()
    val d = MessageDigest.getInstance("SHA-256").digest("tnb-off|$clean".toByteArray(Charsets.UTF_8))
    return d.joinToString("") { "%02x".format(it) }.take(32)
}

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
    @Volatile private var keyIndex: Map<String, CachedPass> = emptyMap()
    @Volatile private var offlineEvents: Set<String> = emptySet()
    /** 2.10.0 : portiques de chaque événement : (nom, catégorie Standard / VIP / VVIP). */
    @Volatile private var eventGates: Map<String, List<Pair<String, String>>> = emptyMap()

    /** Portiques par lesquels ce billet peut entrer (vide : pas de contrainte). */
    fun expectedGates(pass: CachedPass): List<String> {
        if (pass.gate.isNotBlank()) return listOf(pass.gate)
        val kind = if (pass.tierName == "VIP" || pass.tierName == "VVIP") pass.tierName else "Standard"
        return eventGates[pass.eventId].orEmpty().filter { it.second == kind }.map { it.first }
    }

    /** Liste demandée au serveur : « premium » (VIP et VVIP seulement) pour un agent au portique VIP / VVIP. */
    var listScope: String
        get() = prefs.getString("listScope", "") ?: ""
        set(v) = prefs.edit().putString("listScope", v).apply()

    /** Contrôle hors ligne autorisé par l'administrateur pour cet événement (ou, sans événement choisi, pour au moins un). */
    fun offlineAllowed(eventId: String): Boolean = if (eventId.isBlank()) offlineEvents.isNotEmpty() else eventId in offlineEvents

    val hasState: Boolean get() = cached != null || stateFile.exists()

    /** 2.10.1 : la liste des billets est effacée du téléphone après 48 h sans synchronisation réussie (téléphone perdu). */
    private val maxListAgeMs = 48L * 3600_000L
    var lastSyncAt: Long
        get() = prefs.getLong("lastSyncAt", 0)
        set(v) = prefs.edit().putLong("lastSyncAt", v).apply()

    /** Charge l'état depuis le fichier (à appeler hors du fil d'affichage). */
    fun load() {
        if (cached != null || !stateFile.exists()) return
        if (lastSyncAt > 0 && System.currentTimeMillis() - lastSyncAt > maxListAgeMs) {
            stateFile.delete()
            prefs.edit().remove("version").apply()
            return
        }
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
        lastSyncAt = System.currentTimeMillis()
    }

    private fun index(json: JSONObject) {
        val byCode = HashMap<String, CachedPass>()
        val byKey = HashMap<String, CachedPass>()
        val arr = json.optJSONArray("passes") ?: JSONArray()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            // Billet « payé » en mode test (paiement simulé) : jamais valable, même hors ligne (2.9.0).
            if (p.optBoolean("testPayment", false)) continue
            val code = p.optString("passCode").uppercase()
            val key = p.optString("offlineKey").lowercase()
            if (code.isBlank() && key.isBlank()) continue
            val c = CachedPass(code, key, p.optString("eventId"), p.optString("holderName"), p.optString("tierName"), p.optString("status"), p.optString("eventTitle"), p.optString("offlineGate"),
                p.optBoolean("hostInvitation", false), p.optString("eventDate"), p.optString("rsvpStatus") == "declined")
            if (key.isNotBlank()) byKey[key] = c else byCode[code] = c
        }
        // 2.9.3 : événements pour lesquels l'administrateur a autorisé le contrôle hors ligne.
        val off = HashSet<String>()
        val evGates = HashMap<String, List<Pair<String, String>>>()
        val evs = json.optJSONArray("events") ?: JSONArray()
        for (i in 0 until evs.length()) {
            val e = evs.optJSONObject(i) ?: continue
            val ga = e.optJSONArray("gates")
            if (ga != null) evGates[e.optString("id")] = (0 until ga.length()).mapNotNull { ga.optJSONObject(it) }.map { it.optString("name") to it.optString("kind") }
            // 2.9.5 : autorisation valable seulement avec des portiques définis (un portique par lot de billets).
            val gates = e.optJSONObject("offlineScan")?.optJSONArray("gates")
            if (gates != null && gates.length() > 0 && e.optString("status") != "completed") off.add(e.optString("id"))
        }
        offlineEvents = off
        eventGates = evGates
        passIndex = byCode
        keyIndex = byKey
        cached = json
    }

    /** Tous les billets de la liste locale (pour les compteurs). */
    fun allPasses(): Collection<CachedPass> = passIndex.values + keyIndex.values

    /** Billet correspondant à un QR (signature) ou à un code complet ; null si inconnu. */
    fun find(code: String, sig: String?): CachedPass? =
        (if (sig != null) keyIndex[offlineKeyOf(sig)] else null) ?: passIndex[code]

    /** Liste d'agent : les codes complets n'y sont pas (seul un QR lu peut être vérifié hors ligne). */
    val hasOnlyKeys: Boolean get() = passIndex.isEmpty() && keyIndex.isNotEmpty()

    fun state(): JSONObject? = cached

    // ----- File hors connexion -----
    fun queue(): JSONArray = runCatching { JSONArray(prefs.getString("queue", "[]")) }.getOrDefault(JSONArray())

    /** `qr` : contenu complet du QR lu (le serveur revérifie sa signature à la synchronisation). */
    fun enqueue(pass: CachedPass, code: String, qr: String?, gate: String, timestamp: String) {
        val q = queue()
        val item = JSONObject().put("passCode", code).put("gate", gate).put("timestamp", timestamp)
        if (qr != null) item.put("qr", qr)
        q.put(item)
        prefs.edit().putString("queue", q.toString()).apply()
        markUsedLocally(pass.uid)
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
            remove("cookie"); remove("user"); remove("version"); remove("lastSyncAt")
            if (!keepQueue) remove("usedLocal")
        }.apply()
        stateFile.delete()
        cached = null
        offlineEvents = emptySet()
        eventGates = emptyMap()
        passIndex = emptyMap()
        keyIndex = emptyMap()
    }
}
