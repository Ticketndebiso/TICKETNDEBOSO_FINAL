package cd.kolapass.scan

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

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
    /** 3.10.93 : heure et portique de l'entrée (écran « Billets »). */
    val checkedInAt: String = "",
    val checkedInGate: String = "",
) {
    /** Identifiant local unique (empreinte, ou code complet si pas d'empreinte). */
    val uid: String get() = key.ifBlank { code }
}

/** 3.10.93 : billet déjà entré — ici (`local`, scan en attente de confirmation) ou à un autre portique (flux temps réel). */
class UsedInfo(val at: String, val gate: String, val local: Boolean, val ts: Long = System.currentTimeMillis())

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

    // ----- 3.10.93 : paramètres de l'application -----
    var soundOn: Boolean
        get() = prefs.getBoolean("soundOn", true)
        set(v) = prefs.edit().putBoolean("soundOn", v).apply()

    var vibrateOn: Boolean
        get() = prefs.getBoolean("vibrateOn", true)
        set(v) = prefs.edit().putBoolean("vibrateOn", v).apply()

    var keepScreenOn: Boolean
        get() = prefs.getBoolean("keepScreenOn", true)
        set(v) = prefs.edit().putBoolean("keepScreenOn", v).apply()

    /** Durée d'affichage du résultat d'une entrée acceptée (secondes) ; un refus reste 2 s de plus. */
    var resultSeconds: Int
        get() = prefs.getInt("resultSeconds", 3)
        set(v) = prefs.edit().putInt("resultSeconds", v).apply()

    /** Intervalle de synchronisation en arrière-plan (secondes). */
    var syncSeconds: Int
        get() = prefs.getInt("syncSeconds", 15)
        set(v) = prefs.edit().putInt("syncSeconds", v).apply()

    /**
     * 3.10.93 : validation instantanée. Un billet VALIDE de la liste locale est accepté tout de suite (aucune attente du
     * réseau) ; le serveur le confirme dans la seconde, en arrière-plan, et alerte si un autre portique l'avait déjà accepté.
     */
    var instantOn: Boolean
        get() = prefs.getBoolean("instantOn", true)
        set(v) = prefs.edit().putBoolean("instantOn", v).apply()

    /** Dernier résumé (scannés / non scannés, coût) reçu du serveur, gardé pour l'affichage hors ligne. */
    fun saveSummary(eventId: String, json: JSONObject) {
        prefs.edit().putString("sum:$eventId", json.toString()).putLong("sumAt:$eventId", System.currentTimeMillis()).apply()
    }

    fun summary(eventId: String): JSONObject? = prefs.getString("sum:$eventId", null)?.let { runCatching { JSONObject(it) }.getOrNull() }

    fun summaryAt(eventId: String): Long = prefs.getLong("sumAt:$eventId", 0)

    /**
     * Mémorise l'événement et le portique choisis. Renvoie true quand la liste des billets doit être rechargée
     * (passage à un portique VIP / VVIP, ou retour à un portique Standard).
     */
    fun select(eventId: String, gate: String): Boolean {
        this.eventId = eventId
        this.gate = gate
        val scope = if (gate.equals("VIP", true) || gate.equals("VVIP", true)) "premium" else ""
        if (scope == listScope) return false
        listScope = scope
        stateVersion = 0
        return true
    }

    var stateVersion: Long
        get() = prefs.getLong("version", 0)
        set(v) = prefs.edit().putLong("version", v).apply()

    // ----- État (événements, portes, billets) -----
    @Volatile private var cached: JSONObject? = null
    @Volatile private var passIndex: ConcurrentHashMap<String, CachedPass> = ConcurrentHashMap()
    @Volatile private var keyIndex: ConcurrentHashMap<String, CachedPass> = ConcurrentHashMap()
    @Volatile private var offlineEvents: Set<String> = emptySet()
    /** 2.10.0 : portiques de chaque événement : (nom, catégorie Standard / VIP / VVIP). */
    @Volatile private var eventGates: Map<String, List<Pair<String, String>>> = emptyMap()
    /** 3.10.93 : compteurs prêts à l'emploi par événement : [billets, entrés] (calculés une fois, hors du fil d'affichage). */
    @Volatile private var evCounts: Map<String, IntArray> = emptyMap()
    @Volatile private var uidIndex: ConcurrentHashMap<String, CachedPass> = ConcurrentHashMap()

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
        val counts = HashMap<String, IntArray>()
        val byUid = HashMap<String, CachedPass>()
        val arr = json.optJSONArray("passes") ?: JSONArray()
        for (i in 0 until arr.length()) {
            val p = arr.optJSONObject(i) ?: continue
            // Billet « payé » en mode test (paiement simulé) : jamais valable, même hors ligne (2.9.0).
            if (p.optBoolean("testPayment", false)) continue
            val code = p.optString("passCode").uppercase()
            val key = p.optString("offlineKey").lowercase()
            if (code.isBlank() && key.isBlank()) continue
            val c = CachedPass(code, key, p.optString("eventId"), p.optString("holderName"), p.optString("tierName"), p.optString("status"), p.optString("eventTitle"), p.optString("offlineGate"),
                p.optBoolean("hostInvitation", false), p.optString("eventDate"), p.optString("rsvpStatus") == "declined",
                p.optString("checkedInAt"), p.optString("checkedInGate"))
            if (key.isNotBlank()) byKey[key] = c else byCode[code] = c
            byUid[c.uid] = c
            if (c.status != "cancelled") {
                val a = counts.getOrPut(c.eventId) { IntArray(2) }
                a[0]++
                if (c.status == "used") a[1]++
            }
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
        passIndex = ConcurrentHashMap(byCode)
        keyIndex = ConcurrentHashMap(byKey)
        evCounts = counts
        uidIndex = ConcurrentHashMap(byUid)
        cached = json
    }

    /** (entrés, billets) pour un événement, ou pour tous si `eventId` est vide : sans parcourir la liste. */
    fun counts(eventId: String): Pair<Int, Int> {
        var total = 0
        var used = 0
        if (eventId.isBlank()) for (a in evCounts.values) { total += a[0]; used += a[1] }
        else evCounts[eventId]?.let { total = it[0]; used = it[1] }
        // Entrées faites hors ligne et pas encore envoyées.
        for (uid in usedLocally()) {
            val p = uidIndex[uid] ?: continue
            if (p.status == "valid" && (eventId.isBlank() || p.eventId == eventId)) used++
        }
        return used to total
    }

    /** Événements de l'état reçu, par date. */
    fun events(): List<JSONObject> {
        val arr = cached?.optJSONArray("events") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }.sortedBy { it.optString("eventDate") }
    }

    /** Portiques proposés : ceux de l'événement choisi s'il en a, sinon tous. */
    fun gateNames(eventId: String): List<String> {
        val st = cached ?: return emptyList()
        val ev = if (eventId.isBlank()) null else events().firstOrNull { it.optString("id") == eventId }
        fun names(a: JSONArray?, key: String?): List<String> = if (a == null) emptyList() else (0 until a.length()).mapNotNull { i -> if (key == null) a.optString(i) else a.optJSONObject(i)?.optString(key) }
        val own = if (ev == null) emptyList() else names(ev.optJSONArray("gates"), "name") + names(ev.optJSONObject("offlineScan")?.optJSONArray("gates"), null)
        val all = names(st.optJSONObject("settings")?.optJSONArray("gates"), null)
        return (if (own.isNotEmpty()) own else all).filter { it.isNotBlank() }.distinct().ifEmpty { listOf("Portique") }
    }

    /** Date (UTC, ms) de la dernière synchronisation réussie, 0 si jamais. */
    fun lastSync(): Long = lastSyncAt

    /** Tous les billets de la liste locale (pour les compteurs). */
    fun allPasses(): Collection<CachedPass> = passIndex.values + keyIndex.values

    /** Billet correspondant à un QR (signature) ou à un code complet ; null si inconnu. */
    fun find(code: String, sig: String?): CachedPass? =
        (if (sig != null) keyIndex[offlineKeyOf(sig)] else null) ?: passIndex[code]

    /** Liste d'agent : les codes complets n'y sont pas (seul un QR lu peut être vérifié hors ligne). */
    val hasOnlyKeys: Boolean get() = passIndex.isEmpty() && keyIndex.isNotEmpty()

    fun state(): JSONObject? = cached

    // ----- File hors connexion / scans à confirmer (en mémoire : aucune relecture du JSON à chaque scan) -----
    private val lock = Any()
    private var queueCache: ArrayList<JSONObject>? = null

    private fun q(): ArrayList<JSONObject> { // verrou `lock` tenu par l'appelant
        queueCache?.let { return it }
        val l = ArrayList<JSONObject>()
        runCatching {
            val a = JSONArray(prefs.getString("queue", "[]"))
            for (i in 0 until a.length()) a.optJSONObject(i)?.let { l.add(it) }
        }
        queueCache = l
        return l
    }

    private fun saveQueue() { // verrou tenu
        val a = JSONArray()
        q().forEach { a.put(it) }
        prefs.edit().putString("queue", a.toString()).apply()
    }

    /** Copie de la file (envoi, historique). */
    fun queue(): JSONArray = synchronized(lock) { JSONArray().also { a -> q().forEach { a.put(it) } } }

    fun queueSize(): Int = synchronized(lock) { q().size }

    /**
     * `qr` : contenu complet du QR lu (le serveur revérifie sa signature à la synchronisation).
     * `confirm` : scan accepté EN LIGNE sur la liste locale (validation instantanée) : le serveur le confirme, sans le traiter
     * comme un scan hors ligne non autorisé.
     */
    fun enqueue(pass: CachedPass, code: String, qr: String?, gate: String, timestamp: String, confirm: Boolean = false) {
        val item = JSONObject().put("passCode", code).put("gate", gate).put("timestamp", timestamp)
        if (qr != null) item.put("qr", qr)
        if (confirm) item.put("confirm", true)
        synchronized(lock) { q().add(item); saveQueue() }
        markUsedLocally(pass.uid, timestamp, gate)
    }

    /** Retire les n premiers éléments (synchronisés avec succès). */
    fun dropQueued(n: Int) {
        synchronized(lock) {
            val l = q()
            repeat(minOf(n, l.size)) { l.removeAt(0) }
            saveQueue()
        }
    }

    // ----- Billets déjà entrés mais pas encore dans la liste reçue (ici ou à un autre portique) -----
    private val used = ConcurrentHashMap<String, UsedInfo>()
    @Volatile private var usedLoaded = false

    private fun loadUsed() {
        if (usedLoaded) return
        synchronized(lock) {
            if (usedLoaded) return
            (prefs.getStringSet("usedLocal", emptySet()) ?: emptySet()).forEach { used.putIfAbsent(it, UsedInfo("", "", true, 0L)) }
            usedLoaded = true
        }
    }

    private fun persistUsed() {
        prefs.edit().putStringSet("usedLocal", used.filter { it.value.local }.keys.toSet()).apply()
    }

    fun usedLocally(): Set<String> { loadUsed(); return used.keys }

    fun usedInfo(uid: String): UsedInfo? { loadUsed(); return used[uid] }

    fun markUsedLocally(uid: String, at: String = "", gate: String = "") {
        loadUsed()
        used[uid] = UsedInfo(at, gate, true)
        persistUsed()
    }

    /** Entrée signalée en temps réel par un autre portique. true si le billet est connu et n'était pas déjà marqué entré. */
    fun markRemoteUsed(code: String, key: String, at: String, gate: String): Boolean {
        val p = (if (key.isNotBlank()) keyIndex[key.lowercase()] else null) ?: (if (code.isNotBlank()) passIndex[code.uppercase()] else null) ?: return false
        loadUsed()
        if (p.status == "used" || used.containsKey(p.uid)) return false
        used[p.uid] = UsedInfo(at, gate, false)
        return true
    }

    /**
     * Après une mise à jour de la liste : les entrées déjà dans la liste n'ont plus besoin d'être retenues à part. On garde
     * 2 minutes celles qui viennent d'avoir lieu (la liste reçue peut avoir été préparée juste avant).
     */
    fun clearUsedLocally(keepMs: Long = 120_000L) {
        loadUsed()
        val limit = System.currentTimeMillis() - keepMs
        used.entries.removeIf { it.value.ts < limit }
        persistUsed()
    }

    /** Déconnexion : on garde l'adresse du serveur, l'identifiant et la file non envoyée. */
    fun logout() {
        val keepQueue = queueSize() > 0
        prefs.edit().apply {
            remove("cookie"); remove("user"); remove("version"); remove("lastSyncAt")
            if (!keepQueue) remove("usedLocal")
        }.apply()
        stateFile.delete()
        cached = null
        offlineEvents = emptySet()
        eventGates = emptyMap()
        passIndex = ConcurrentHashMap()
        keyIndex = ConcurrentHashMap()
        evCounts = emptyMap()
        uidIndex = ConcurrentHashMap()
        synchronized(lock) { queueCache = null }
        used.clear()
        usedLoaded = false
    }
}
