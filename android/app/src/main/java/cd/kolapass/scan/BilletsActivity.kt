package cd.kolapass.scan

import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.view.WindowManager
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.EditText
import android.widget.ListView
import android.widget.Spinner
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * 4 : billets scannés et non scannés. Totaux, nombre et coût total des billets non scannés (calculés par le serveur,
 * gardés pour l'affichage hors ligne), puis la liste des billets de l'événement (onglets, recherche).
 */
class BilletsActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api
    private lateinit var adapter: RowAdapter
    private lateinit var eventSpinner: Spinner
    private lateinit var search: EditText
    private lateinit var empty: TextView
    private lateinit var tabUnscanned: MaterialButton
    private lateinit var tabScanned: MaterialButton

    private var eventIds = listOf("")
    private var showScanned = false
    private var building = false
    private var listJob: Job? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Noms des porteurs à l'écran : ni capture d'écran ni aperçu dans les applications récentes.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.activity_billets)
        store = Store(this)
        api = Api(store)
        eventSpinner = findViewById(R.id.eventSpinner)
        search = findViewById(R.id.search)
        empty = findViewById(R.id.empty)
        tabUnscanned = findViewById(R.id.tabUnscanned)
        tabScanned = findViewById(R.id.tabScanned)
        adapter = RowAdapter(this)
        findViewById<ListView>(R.id.list).adapter = adapter
        findViewById<View>(R.id.back).setOnClickListener { finish() }

        tabUnscanned.setOnClickListener { showScanned = false; refreshAll() }
        tabScanned.setOnClickListener { showScanned = true; refreshAll() }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) { renderList() }
        })
        eventSpinner.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                if (building) return
                refreshAll()
                fetchSummary()
            }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }

        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            buildEvents()
            refreshAll()
            // Mise à jour : listes (état) puis résumé du serveur.
            runCatching { Sync.run(store, api) }
            buildEvents()
            refreshAll()
            fetchSummary()
        }
    }

    private fun currentEvent(): String = eventIds.getOrElse(eventSpinner.selectedItemPosition) { "" }

    private fun buildEvents() {
        val events = store.events()
        val keep = if (eventIds.size > 1) currentEvent() else store.eventId
        eventIds = listOf("") + events.map { it.optString("id") }
        building = true
        eventSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Tous les événements") + events.map { it.optString("title") })
        eventSpinner.setSelection(eventIds.indexOf(keep).coerceAtLeast(0), false)
        eventSpinner.post { building = false }
    }

    private fun fetchSummary() {
        val id = currentEvent()
        lifecycleScope.launch {
            Sync.summary(store, api, id)
            if (id == currentEvent()) { renderSummary(); renderList() }
        }
    }

    private fun refreshAll() {
        renderSummary()
        renderList()
    }

    private fun renderSummary() {
        val id = currentEvent()
        val sum = store.summary(id)
        val cur = pickSummary(sum, id)
        val at = store.summaryAt(id)
        val (localEntered, localTotal) = store.counts(id)
        val totalsView = findViewById<TextView>(R.id.totals)
        val costView = findViewById<TextView>(R.id.unscannedCost)
        val breakdown = findViewById<TextView>(R.id.breakdown)
        if (cur == null) {
            // Pas encore de résumé du serveur (jamais en ligne depuis cet écran) : chiffres de la liste locale.
            totalsView.text = "Billets : ${fmtInt(localTotal)} · Scannés : ${fmtInt(localEntered)} · Non scannés : ${fmtInt(localTotal - localEntered)}"
            costView.text = "Coût total des billets non scannés : indisponible (connectez-vous au réseau une fois)"
            breakdown.text = ""
            return
        }
        val total = cur.optInt("total")
        val scanned = cur.optInt("scanned")
        val unscanned = cur.optInt("unscanned")
        val rate = if (total > 0) scanned * 100.0 / total else 0.0
        totalsView.text = "Billets : ${fmtInt(total)}\nScannés : ${fmtInt(scanned)} (${String.format(java.util.Locale.FRANCE, "%.1f", rate)} %)\nNon scannés : ${fmtInt(unscanned)}"
        costView.text = "Non scannés : ${fmtInt(unscanned)} billet(s)\nCoût total : ${fmtMoney(cur.optDouble("unscannedValueUSD"))}" +
            if (at > 0 && System.currentTimeMillis() - at > 120_000) "\n(calculé à ${fmtTime(at)}, hors ligne ?)" else ""
        val sb = StringBuilder()
        if (id.isBlank()) {
            val evs = sum?.optJSONArray("events")
            if (evs != null) for (i in 0 until evs.length()) {
                val e = evs.optJSONObject(i) ?: continue
                sb.append("• ${e.optString("title")} : ${fmtInt(e.optInt("scanned"))}/${fmtInt(e.optInt("total"))} scannés · ${fmtInt(e.optInt("unscanned"))} non scannés · ${fmtMoney(e.optDouble("unscannedValueUSD"))}\n")
            }
        } else {
            val tiers = cur.optJSONArray("tiers")
            if (tiers != null && tiers.length() > 0) {
                sb.append("Par catégorie\n")
                for (i in 0 until tiers.length()) {
                    val t = tiers.optJSONObject(i) ?: continue
                    sb.append("• ${t.optString("name")} : ${fmtInt(t.optInt("scanned"))}/${fmtInt(t.optInt("total"))} scannés · ${fmtInt(t.optInt("unscanned"))} non scannés (${fmtMoney(t.optDouble("unscannedValueUSD"))})\n")
                }
            }
            val gates = cur.optJSONArray("gates")
            if (gates != null && gates.length() > 0) {
                sb.append("\nEntrées par portique\n")
                for (i in 0 until gates.length()) {
                    val g = gates.optJSONObject(i) ?: continue
                    sb.append("• ${g.optString("gate")} : ${fmtInt(g.optInt("count"))}\n")
                }
            }
            val blocked = cur.optInt("blocked")
            if (blocked > 0) sb.append("\n$blocked billet(s) annulé(s) ou bloqué(s) (hors totaux)")
        }
        breakdown.text = sb.toString().trimEnd()
    }

    /** Liste des billets : construite hors du fil d'affichage (plusieurs milliers de billets possibles). */
    private fun renderList() {
        val id = currentEvent()
        val q = search.text.toString().trim().lowercase()
        val scannedTab = showScanned
        listJob?.cancel()
        listJob = lifecycleScope.launch {
            val built = withContext(Dispatchers.Default) {
                val used = store.usedLocally()
                val all = store.allPasses().filter { (id.isBlank() || it.eventId == id) && (it.status == "valid" || it.status == "used") }
                val (done, todo) = all.partition { it.status == "used" || it.uid in used }
                val pick = (if (scannedTab) done else todo).filter {
                    q.isEmpty() || (it.holderName + " " + it.code + " " + it.tierName).lowercase().contains(q)
                }
                val sorted = if (scannedTab) pick.sortedByDescending { it.checkedInAt } else pick.sortedWith(compareBy<CachedPass>({ it.tierName }, { it.code }))
                val rows = sorted.take(3000).map { p ->
                    val title = "${p.tierName} · ${p.code}"
                    val sub = if (scannedTab) {
                        if (p.status == "used") listOf(p.holderName, "entré " + fmtDate(p.checkedInAt), p.checkedInGate).filter { it.isNotBlank() }.joinToString(" · ")
                        else listOf(p.holderName, "entré hors ligne (à envoyer)").filter { it.isNotBlank() }.joinToString(" · ")
                    } else p.holderName
                    Row(title, sub, if (scannedTab) R.color.ok else 0)
                }
                Triple(rows, done.size, todo.size)
            }
            adapter.rows = built.first
            tabUnscanned.text = "Non scannés (${fmtInt(built.third)})"
            tabScanned.text = "Scannés (${fmtInt(built.second)})"
            // L'onglet actif est plein, l'autre est vide.
            tabUnscanned.alpha = if (scannedTab) 0.6f else 1f
            tabScanned.alpha = if (scannedTab) 1f else 0.6f
            empty.visibility = if (built.first.isEmpty()) View.VISIBLE else View.GONE
        }
    }
}
