package cd.kolapass.scan

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.text.InputFilter
import android.text.InputType
import android.view.View
import android.view.WindowManager
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.mlkit.vision.MlKitAnalyzer
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class ScanActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api

    private lateinit var preview: PreviewView
    private lateinit var eventSpinner: Spinner
    private lateinit var gateSpinner: Spinner
    private lateinit var status: TextView
    private lateinit var resultPanel: View
    private lateinit var resultTitle: TextView
    private lateinit var resultName: TextView
    private lateinit var resultDetail: TextView
    private lateinit var torch: Button

    private var controller: LifecycleCameraController? = null
    private var scanner: BarcodeScanner? = null
    private var torchOn = false

    private var online = true
    private var processing = false
    private var lastValue = ""
    private var lastValueAt = 0L
    private val syncLock = Mutex()

    private var eventIds = listOf<String>()
    private var gates = listOf<String>()
    private var buildingSpinners = false
    private var spinnerKey = ""

    private val handler = Handler(Looper.getMainLooper())
    private val hideResult = Runnable { resultPanel.visibility = View.GONE }
    private var tone: ToneGenerator? = null

    private val askCamera = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startCamera()
        else findViewById<TextView>(R.id.hint).text = "Caméra refusée : autorisez-la dans les paramètres, ou utilisez « Saisir un code »."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 2.10.1 : noms des porteurs à l'écran : ni capture d'écran ni aperçu dans les applications récentes.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.activity_scan)
        store = Store(this)
        api = Api(store)

        preview = findViewById(R.id.preview)
        eventSpinner = findViewById(R.id.eventSpinner)
        gateSpinner = findViewById(R.id.gateSpinner)
        status = findViewById(R.id.status)
        resultPanel = findViewById(R.id.resultPanel)
        resultTitle = findViewById(R.id.resultTitle)
        resultName = findViewById(R.id.resultName)
        resultDetail = findViewById(R.id.resultDetail)
        torch = findViewById(R.id.torch)

        val user = store.userJson?.let { runCatching { JSONObject(it) }.getOrNull() }
        findViewById<TextView>(R.id.agentName).text =
            listOfNotNull(user?.optString("name")?.ifBlank { null }, store.serverUrl.removePrefix("https://")).joinToString(" · ")

        resultPanel.setOnClickListener { handler.removeCallbacks(hideResult); resultPanel.visibility = View.GONE }
        findViewById<Button>(R.id.logout).setOnClickListener { confirmLogout() }
        findViewById<Button>(R.id.manual).setOnClickListener { manualEntry() }
        findViewById<Button>(R.id.sync).setOnClickListener { lifecycleScope.launch { syncNow(manual = true) } }
        torch.setOnClickListener { toggleTorch() }

        val listener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (buildingSpinners) return
                store.eventId = eventIds.getOrElse(eventSpinner.selectedItemPosition) { "" }
                store.gate = gates.getOrElse(gateSpinner.selectedItemPosition) { "" }
                // 2.10.0 : au portique VIP / VVIP, l'agent ne reçoit que les billets VIP et VVIP (liste rechargée).
                val scope = if (store.gate.equals("VIP", true) || store.gate.equals("VVIP", true)) "premium" else ""
                if (scope != store.listScope) { store.listScope = scope; store.stateVersion = 0; lifecycleScope.launch { syncNow(manual = false) } }
                updateStatus()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
        eventSpinner.onItemSelectedListener = listener
        gateSpinner.onItemSelectedListener = listener

        tone = runCatching { ToneGenerator(AudioManager.STREAM_MUSIC, 100) }.getOrNull()
        applyState()
        // Liste des billets en cache : lue hors du fil d'affichage (peut faire plusieurs Mo).
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            applyState()
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) startCamera()
        else askCamera.launch(Manifest.permission.CAMERA)

        // Boucle de fond : envoi des scans hors ligne + mise à jour de la liste des billets.
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    syncNow(manual = false)
                    delay(15_000)
                }
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        handler.removeCallbacksAndMessages(null)
        scanner?.close()
        tone?.release()
    }

    // ---------------------------------------------------------------------
    // Caméra
    // ---------------------------------------------------------------------
    private fun startCamera() {
        val sc = BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build())
        scanner = sc
        val executor = ContextCompat.getMainExecutor(this)
        val c = LifecycleCameraController(this)
        c.setEnabledUseCases(CameraController.IMAGE_ANALYSIS)
        c.setImageAnalysisAnalyzer(executor, MlKitAnalyzer(listOf(sc), CameraController.COORDINATE_SYSTEM_VIEW_REFERENCED, executor) { result ->
            val value = result?.getValue(sc)?.firstOrNull()?.rawValue
            if (!value.isNullOrBlank()) onScanned(value)
        })
        c.bindToLifecycle(this)
        preview.controller = c
        controller = c
    }

    private fun toggleTorch() {
        val c = controller ?: return
        torchOn = !torchOn
        c.enableTorch(torchOn)
        torch.text = if (torchOn) "Lampe ✓" else "Lampe"
    }

    // ---------------------------------------------------------------------
    // Scan
    // ---------------------------------------------------------------------
    private fun onScanned(raw: String) {
        val now = System.currentTimeMillis()
        // Un billet resté devant la caméra n'est revalidé qu'après 4 s SANS l'avoir vu
        // (sinon il passerait en « DÉJÀ ENTRÉ » alors que la personne vient d'entrer).
        val fresh = raw != lastValue || now - lastValueAt > 4000
        lastValue = raw; lastValueAt = now
        if (!fresh || processing || resultPanel.visibility == View.VISIBLE) return
        check(raw)
    }

    private fun check(raw: String) {
        processing = true
        val gate = gates.getOrElse(gateSpinner.selectedItemPosition) { "Portique" }
        val eventId = eventIds.getOrElse(eventSpinner.selectedItemPosition) { "" }
        lifecycleScope.launch {
            try {
                // Déjà hors ligne : contrôle local immédiat (la boucle de fond détecte le retour du réseau).
                if (!online) { offlineCheck(raw, gate, eventId); return@launch }
                val body = JSONObject().put("code", raw).put("gate", gate)
                if (eventId.isNotBlank()) body.put("eventId", eventId)
                val res = withContext(Dispatchers.IO) { api.call("POST", "/api/scan", body, timeoutMs = 4000) }
                // Serveur joignable mais en panne (base indisponible : 503 ; serveur arrêté derrière le proxy :
                // 502/504) : contrôle hors ligne, comme sans réseau. Le scan sera envoyé à la synchronisation.
                if (res.code >= 500) { setOnline(false); offlineCheck(raw, gate, eventId); return@launch }
                setOnline(true)
                when {
                    res.code == 401 -> return@launch sessionExpired()
                    !res.ok -> showResult(Tone.WARN, "ERREUR", "", res.error)
                    else -> showServerResult(res.body.optJSONObject("result") ?: JSONObject())
                }
            } catch (e: IOException) {
                setOnline(false)
                offlineCheck(raw, gate, eventId)
            } finally {
                processing = false
            }
        }
    }

    private fun showServerResult(r: JSONObject) {
        val pass = r.optJSONObject("pass")
        val name = pass?.optString("holderName").orEmpty()
        val tier = listOfNotNull(pass?.optString("tierName")?.ifBlank { null }, pass?.optString("passCode")?.ifBlank { null }).joinToString(" · ")
        when (r.optString("outcome")) {
            "valid_entry" -> showResult(Tone.OK, if (r.optBoolean("invitation")) "INVITATION OK" else "ENTRÉE OK", name,
                tier + if (r.optBoolean("declined")) "\nCet invité avait DÉCLINÉ sa présence : vérifiez son identité." else "")
            "fraud_duplicate" -> showResult(Tone.WARN, "DÉJÀ ENTRÉ", name,
                "Billet déjà scanné le ${formatDate(r.optString("previousCheckIn"))}" +
                    (pass?.optString("checkedInGate")?.ifBlank { null }?.let { " — $it" } ?: "") + "\n$tier")
            "blacklisted" -> showResult(Tone.KO, "BILLET BLOQUÉ", name, "Annulé ou bloqué par l'organisateur.\n$tier")
            else -> when {
                r.optBoolean("tooEarly") -> showResult(Tone.WARN, "TROP TÔT", name, "Invitation : l'entrée ouvre 12 h avant l'événement${r.optString("entryOpensAt").ifBlank { null }?.let { " (à partir du ${formatDate(it)})" } ?: ""}.\nNe laissez pas entrer pour l'instant.")
                r.optBoolean("tooLate") -> showResult(Tone.KO, "INVITATION EXPIRÉE", name, "L'événement est terminé depuis plus de 48 h : entrée refusée.")
                r.optBoolean("wrongGate") -> showResult(Tone.KO, "MAUVAIS PORTIQUE", name, r.optString("gateMessage").ifBlank { "Veuillez vous présenter au portique : ${r.optString("expectedGate")} pour un scan sécurisé." })
                r.optBoolean("testPass") -> showResult(Tone.KO, "BILLET DE TEST", name, "Acheté en mode test (paiement simulé) : non valable.")
                r.optBoolean("eventCancelled") -> showResult(Tone.KO, "ÉVÉNEMENT ANNULÉ", name, "Billet annulé et remboursable : entrée refusée.\n${pass?.optString("eventTitle")}")
                r.optBoolean("eventClosed") -> showResult(Tone.KO, "REFUSÉ", name, "Événement clôturé (${pass?.optString("eventTitle")})")
                r.optBoolean("wrongEvent") -> showResult(Tone.KO, "AUTRE ÉVÉNEMENT", name, "Ce billet est pour : ${pass?.optString("eventTitle")}")
                else -> showResult(Tone.KO, "BILLET INVALIDE", "", "Code inconnu ou QR falsifié.")
            }
        }
    }

    /** Contrôle sans réseau, sur la liste des billets reçue lors de la dernière synchronisation. */
    private fun offlineCheck(raw: String, gate: String, eventId: String) {
        // 2.9.3 : scan uniquement en ligne, sauf si l'administrateur a autorisé le contrôle hors ligne pour
        // l'événement (hors ligne, deux portiques ne se voient pas : un billet copié entrerait deux fois).
        if (!store.offlineAllowed(eventId)) {
            showResult(Tone.WARN, "CONNEXION REQUISE", "", "Pas de réseau : le contrôle hors ligne n'est pas autorisé par l'administrateur.\nNe laissez pas entrer. Attendez le retour du réseau ou appelez un responsable.")
            updateStatus()
            return
        }
        val code = extractCode(raw)
        val sig = extractSig(raw)
        // Liste d'agent : seuls les QR lus se vérifient hors ligne (la liste ne contient pas les codes complets).
        if (sig == null && store.hasOnlyKeys) {
            showResult(Tone.WARN, "VÉRIFICATION IMPOSSIBLE", "", "Saisie manuelle impossible hors ligne : scannez le QR code, ou attendez le retour du réseau.\nNe laissez pas entrer sans vérification.")
            updateStatus()
            return
        }
        val pass = if (code.isBlank()) null else store.find(code, sig)
        val suffix = "\n(hors ligne — sera synchronisé)"
        when {
            pass == null && store.listScope == "premium" -> showResult(Tone.KO, "PAS DANS LA LISTE VIP / VVIP", "", "S'il s'agit d'un billet Standard : veuillez vous présenter à un portique Standard pour un scan sécurisé.\n(hors ligne)")
            pass == null -> showResult(Tone.KO, "BILLET INVALIDE", "", "Code inconnu dans la liste locale.\n(hors ligne)")
            eventId.isNotBlank() && pass.eventId != eventId -> showResult(Tone.KO, "AUTRE ÉVÉNEMENT", pass.holderName, "Ce billet est pour : ${pass.eventTitle}")
            !store.offlineAllowed(pass.eventId) -> showResult(Tone.WARN, "CONNEXION REQUISE", pass.holderName, "Contrôle hors ligne non autorisé pour : ${pass.eventTitle}\nNe laissez pas entrer sans réseau.")
            // 2.9.5 / 2.10.0 : chaque billet passe par son portique (celui de son lot, ou VIP / VVIP) : un billet
            // copié revient donc au même téléphone.
            pass.status == "valid" && pass.uid !in store.usedLocally() && store.expectedGates(pass).let { ex -> ex.isNotEmpty() && ex.none { it.equals(gate, ignoreCase = true) } } ->
                showResult(Tone.KO, "MAUVAIS PORTIQUE", pass.holderName, "Veuillez vous présenter au portique : ${store.expectedGates(pass).joinToString(" ou ")} pour un scan sécurisé.")
            pass.status == "blacklisted" || pass.status == "cancelled" -> showResult(Tone.KO, "BILLET BLOQUÉ", pass.holderName, pass.tierName)
            // 3.0.0 : fenêtre d'entrée des invitations (12 h avant, 48 h après), vérifiée aussi hors ligne.
            pass.invitation && pass.status == "valid" && windowState(pass.eventDate) < 0 -> showResult(Tone.WARN, "TROP TÔT", pass.holderName, "Invitation : l'entrée ouvre 12 h avant l'événement.\nNe laissez pas entrer pour l'instant.\n(hors ligne)")
            pass.invitation && pass.status == "valid" && windowState(pass.eventDate) > 0 -> showResult(Tone.KO, "INVITATION EXPIRÉE", pass.holderName, "L'événement est terminé depuis plus de 48 h.\n(hors ligne)")
            pass.status == "used" || pass.uid in store.usedLocally() -> showResult(Tone.WARN, "DÉJÀ ENTRÉ", pass.holderName, "${pass.tierName} · ${pass.code}\n(hors ligne)")
            else -> {
                store.enqueue(pass, code, if (sig != null) raw.trim() else null, gate, isoNow())
                showResult(Tone.OK, if (pass.invitation) "INVITATION OK" else "ENTRÉE OK", pass.holderName,
                    "${pass.tierName} · ${pass.code}$suffix" + if (pass.declined) "\nCet invité avait DÉCLINÉ sa présence : vérifiez son identité." else "")
            }
        }
        updateStatus()
    }

    /** -1 : avant l'ouverture (12 h avant), 1 : après la fermeture (48 h après), 0 : dans la fenêtre ou date inconnue. */
    private fun windowState(eventDate: String): Int {
        if (eventDate.isBlank()) return 0
        val t = runCatching {
            SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(eventDate.take(19))?.time
        }.getOrNull() ?: return 0
        val now = System.currentTimeMillis()
        return when { now < t - 12 * 3600_000L -> -1; now > t + 48 * 3600_000L -> 1; else -> 0 }
    }

    /** Signature contenue dans le QR (null pour un code tapé à la main). */
    private fun extractSig(raw: String): String? {
        val s = raw.trim()
        if (!s.startsWith("{")) return null
        return runCatching { JSONObject(s).optString("sig").trim().ifBlank { null } }.getOrNull()
    }

    private fun extractCode(raw: String): String {
        val s = raw.trim()
        if (s.startsWith("{")) {
            runCatching { return JSONObject(s).optString("code").trim().uppercase() }
        }
        return s.substringBefore('#').trim().uppercase()
    }

    private fun manualEntry() {
        val input = EditText(this).apply {
            hint = "Ex. E01-ABCD234567"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
            filters = arrayOf(InputFilter.AllCaps(), InputFilter.LengthFilter(40))
        }
        val box = FrameLayout(this).apply {
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad / 2, pad, 0)
            addView(input)
        }
        AlertDialog.Builder(this)
            .setTitle("Saisir le code du billet")
            .setView(box)
            .setPositiveButton("Vérifier") { _, _ ->
                val code = input.text.toString().trim()
                if (code.isNotBlank() && !processing) check(code)
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    // ---------------------------------------------------------------------
    // Affichage du résultat
    // ---------------------------------------------------------------------
    private enum class Tone { OK, WARN, KO }

    private fun showResult(t: Tone, title: String, name: String, detail: String) {
        val color = when (t) { Tone.OK -> R.color.ok; Tone.WARN -> R.color.warn; Tone.KO -> R.color.ko }
        resultPanel.setBackgroundColor(ContextCompat.getColor(this, color))
        resultTitle.text = title
        resultName.text = name
        resultName.visibility = if (name.isBlank()) View.GONE else View.VISIBLE
        resultDetail.text = detail
        resultPanel.visibility = View.VISIBLE
        handler.removeCallbacks(hideResult)
        handler.postDelayed(hideResult, if (t == Tone.OK) 2500 else 5000)

        tone?.startTone(if (t == Tone.OK) ToneGenerator.TONE_PROP_ACK else ToneGenerator.TONE_SUP_ERROR, if (t == Tone.OK) 200 else 700)
        vibrate(if (t == Tone.OK) longArrayOf(0, 80) else longArrayOf(0, 250, 120, 250))
    }

    @Suppress("DEPRECATION")
    private fun vibrate(pattern: LongArray) {
        val v = getSystemService(Vibrator::class.java) ?: return
        if (!v.hasVibrator()) return
        if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(pattern, -1)) else v.vibrate(pattern, -1)
    }

    // ---------------------------------------------------------------------
    // Synchronisation
    // ---------------------------------------------------------------------
    private suspend fun syncNow(manual: Boolean) {
        if (!syncLock.tryLock()) return
        try {
            val queue = store.queue()
            var rejected = 0
            if (queue.length() > 0) {
                val res = withContext(Dispatchers.IO) { api.call("POST", "/api/scan/sync", JSONObject().put("scans", queue)) }
                if (res.code == 401) return sessionExpired()
                if (res.code >= 500) throw IOException("Serveur indisponible (${res.code})") // scans gardés en attente
                if (res.ok) {
                    store.dropQueued(queue.length())
                    val results = res.body.optJSONObject("result")?.optJSONArray("results") ?: JSONArray()
                    for (i in 0 until results.length()) if (results.optJSONObject(i)?.optString("outcome") .let { it != "valid_entry" && it != "already_synced" } == true) rejected++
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
            if (code == 401) return sessionExpired()
            if (code >= 500) throw IOException("Serveur indisponible ($code)")
            if (code == 403) { // mot de passe provisoire non changé, ou double authentification à activer (écran de connexion)
                store.cookie = null
                return sessionExpired()
            }
            if (updated) {
                if (store.queue().length() == 0) store.clearUsedLocally()
                applyState()
            }
            setOnline(true)
            if (rejected > 0) Toast.makeText(this, "$rejected scan(s) hors ligne refusé(s) par le serveur (déjà entrés ailleurs ?) — voir le journal.", Toast.LENGTH_LONG).show()
            else if (manual) Toast.makeText(this, "Synchronisé", Toast.LENGTH_SHORT).show()
        } catch (e: IOException) {
            setOnline(false)
            if (manual) Toast.makeText(this, "Serveur injoignable : les scans restent en attente.", Toast.LENGTH_LONG).show()
        } finally {
            syncLock.unlock()
            updateStatus()
        }
    }

    /** Remplit les listes événement / porte à partir de l'état reçu, en gardant la sélection. */
    private fun applyState() {
        val state = store.state() ?: JSONObject()
        val settings = state.optJSONObject("settings") ?: JSONObject()
        findViewById<TextView>(R.id.orgName).text = settings.optString("brandName").ifBlank { "Ticket Nde Biso" }

        val events = state.optJSONArray("events") ?: JSONArray()
        val evList = (0 until events.length()).mapNotNull { events.optJSONObject(it) }.sortedBy { it.optString("eventDate") }
        eventIds = listOf("") + evList.map { it.optString("id") }
        val evLabels = listOf("Tous les événements") + evList.map { "${it.optString("title")} — ${formatDate(it.optString("eventDate"))}" }

        val gArr = settings.optJSONArray("gates") ?: JSONArray()
        // 2.9.5 : on ajoute les portiques des événements en contrôle hors ligne (un portique par lot de billets).
        val evGates = evList.flatMap { e -> e.optJSONObject("offlineScan")?.optJSONArray("gates")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList() }
        gates = ((0 until gArr.length()).map { gArr.optString(it) } + evGates).filter { it.isNotBlank() }.distinct().ifEmpty { listOf("Portique") }

        // Listes reconstruites seulement si elles ont changé (pas de saut pendant que l'agent choisit).
        val key = evLabels.joinToString("|") + "#" + gates.joinToString("|")
        if (key != spinnerKey) {
            spinnerKey = key
            buildingSpinners = true
            eventSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, evLabels)
            gateSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, gates.map { "Porte : $it" })
            eventSpinner.setSelection(eventIds.indexOf(store.eventId).coerceAtLeast(0), false)
            gateSpinner.setSelection(gates.indexOf(store.gate).coerceAtLeast(0), false)
            // Les écouteurs reçoivent l'événement de sélection après coup : on lève le drapeau ensuite.
            eventSpinner.post { buildingSpinners = false }
        }
        updateStatus()
    }

    private fun setOnline(v: Boolean) { online = v; updateStatus() }

    private fun updateStatus() {
        val eventId = eventIds.getOrElse(eventSpinner.selectedItemPosition) { "" }
        val used = store.usedLocally()
        val list = store.allPasses().filter { (eventId.isBlank() || it.eventId == eventId) && it.status != "cancelled" }
        val entered = list.count { it.status == "used" || it.uid in used }
        val pending = store.queue().length()
        status.text = buildString {
            append(if (online) "● En ligne" else if (store.offlineAllowed(eventId)) "○ HORS LIGNE" else "○ HORS LIGNE — scan bloqué (connexion requise)")
            append(" · $entered/${list.size} entrés")
            if (pending > 0) append(" · $pending en attente d'envoi")
        }
        status.setTextColor(ContextCompat.getColor(this, if (online) R.color.ok else R.color.warn))
    }

    // ---------------------------------------------------------------------
    // Session
    // ---------------------------------------------------------------------
    private fun sessionExpired() {
        Toast.makeText(this, "Session expirée : reconnectez-vous.", Toast.LENGTH_LONG).show()
        store.cookie = null
        startActivity(Intent(this, LoginActivity::class.java))
        finish()
    }

    private fun confirmLogout() {
        val pending = store.queue().length()
        AlertDialog.Builder(this)
            .setTitle("Se déconnecter ?")
            .setMessage(if (pending > 0) "$pending scan(s) hors ligne n'ont pas encore été envoyés. Ils seront envoyés à la prochaine connexion sur ce téléphone." else "Vous devrez saisir à nouveau votre mot de passe.")
            .setPositiveButton("Déconnexion") { _, _ ->
                lifecycleScope.launch {
                    runCatching { withContext(Dispatchers.IO) { api.call("POST", "/api/auth/logout") } }
                    store.logout()
                    startActivity(Intent(this@ScanActivity, LoginActivity::class.java))
                    finish()
                }
            }
            .setNegativeButton("Annuler", null)
            .show()
    }

    // ---------------------------------------------------------------------
    private fun isoNow(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        .apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date())

    private fun formatDate(iso: String?): String {
        if (iso.isNullOrBlank()) return ""
        return runCatching {
            val p = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
            val d = p.parse(iso.take(19)) ?: return iso
            SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(d)
        }.getOrDefault(iso)
    }
}
