package cd.kolapass.scan

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException

/**
 * Accueil de l'agent (3.10.93) : l'application n'ouvre plus la caméra toute seule. Quatre options :
 * 1. commencer le scan (choix de l'événement puis caméra), 2. paramètres, 3. historique, 4. billets scannés / non scannés.
 */
class HomeActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api
    private var online = true

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_home)
        store = Store(this)
        api = Api(store)
        if (store.cookie == null && !store.hasState) { goLogin(this); finish(); return }

        findViewById<View>(R.id.cardScan).setOnClickListener { startActivity(Intent(this, ChoixActivity::class.java).putExtra("scan", true)) }
        findViewById<View>(R.id.changeEvent).setOnClickListener { startActivity(Intent(this, ChoixActivity::class.java).putExtra("scan", false)) }
        findViewById<View>(R.id.cardParams).setOnClickListener { startActivity(Intent(this, ParametresActivity::class.java)) }
        findViewById<View>(R.id.cardHistory).setOnClickListener { startActivity(Intent(this, HistoriqueActivity::class.java)) }
        findViewById<View>(R.id.cardTickets).setOnClickListener { startActivity(Intent(this, BilletsActivity::class.java)) }

        refresh()
        // Liste des billets en cache : lue hors du fil d'affichage (peut faire plusieurs Mo).
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            refresh()
        }
        // Synchronisation en arrière-plan tant que l'accueil est visible.
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (true) {
                    tick()
                    delay(store.syncSeconds * 1000L)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (::store.isInitialized) refresh()
    }

    private suspend fun tick() {
        try {
            val r = Sync.run(store, api)
            if (r != null) {
                if (r.code == 401) return sessionExpired()
                if (r.code == 403) { store.cookie = null; return sessionExpired() }
            }
            Sync.summary(store, api, store.eventId)
            online = true
        } catch (e: IOException) {
            online = false
        }
        refresh()
    }

    private fun refresh() {
        val st = store.state()
        findViewById<TextView>(R.id.orgName).text = st?.optJSONObject("settings")?.optString("brandName")?.ifBlank { null } ?: "Ticket Nde Biso"
        val user = store.userJson?.let { runCatching { JSONObject(it) }.getOrNull() }
        findViewById<TextView>(R.id.agentName).text =
            listOfNotNull(user?.optString("name")?.ifBlank { null }, store.serverUrl.removePrefix("https://").removePrefix("http://")).joinToString(" · ")

        val eventId = store.eventId
        val evTitle = when {
            st == null -> "chargement…"
            eventId.isBlank() -> "Tous les événements"
            else -> store.events().firstOrNull { it.optString("id") == eventId }?.optString("title") ?: "à choisir"
        }
        val gate = store.gate.ifBlank { "à choisir" }
        findViewById<TextView>(R.id.selection).text = "Événement : $evTitle\nPortique : $gate"

        val pending = store.queue().length()
        val mode = when {
            online -> "● En ligne"
            store.offlineAllowed(eventId) -> "○ Hors ligne (contrôle hors ligne autorisé)"
            else -> "○ Hors ligne : scan bloqué (connexion requise)"
        }
        val statusView = findViewById<TextView>(R.id.status)
        statusView.text = mode + (if (pending > 0) " · $pending scan(s) à envoyer" else "") + "\nDernière synchronisation : ${fmtTime(store.lastSync())}"
        statusView.setTextColor(ContextCompat.getColor(this, if (online) R.color.ok else R.color.warn))

        findViewById<TextView>(R.id.sub1).text = if (st == null) "Chargement de la liste des billets…" else "$evTitle · Portique $gate"

        val sum = pickSummary(store.summary(eventId), eventId)
        findViewById<TextView>(R.id.sub4).text = if (sum != null)
            "${fmtInt(sum.optInt("scanned"))} scannés · ${fmtInt(sum.optInt("unscanned"))} non scannés · ${fmtMoney(sum.optDouble("unscannedValueUSD"))} à encaisser"
        else {
            val (entered, total) = store.counts(eventId)
            "${fmtInt(entered)} entrés sur ${fmtInt(total)} billets (listes, nombre et coût des non scannés)"
        }
        findViewById<TextView>(R.id.sub3).text = if (pending > 0) "$pending scan(s) en attente d'envoi · entrées, doublons, refus" else "Tous les passages : entrées, doublons, refus"
    }

    private fun sessionExpired() {
        Toast.makeText(this, "Session expirée : reconnectez-vous.", Toast.LENGTH_LONG).show()
        store.cookie = null
        goLogin(this)
        finish()
    }
}
