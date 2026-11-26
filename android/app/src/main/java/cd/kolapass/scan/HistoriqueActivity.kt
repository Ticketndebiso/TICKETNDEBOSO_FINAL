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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** 3 : historique des scans (journal reçu du serveur + scans faits hors ligne pas encore envoyés). */
class HistoriqueActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api
    private lateinit var adapter: RowAdapter
    private lateinit var filter: Spinner
    private lateinit var search: EditText
    private lateinit var summary: TextView
    private lateinit var empty: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Noms des porteurs à l'écran : ni capture d'écran ni aperçu dans les applications récentes.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.activity_historique)
        store = Store(this)
        api = Api(store)
        filter = findViewById(R.id.filter)
        search = findViewById(R.id.search)
        summary = findViewById(R.id.summary)
        empty = findViewById(R.id.empty)
        adapter = RowAdapter(this)
        findViewById<ListView>(R.id.list).adapter = adapter
        findViewById<View>(R.id.back).setOnClickListener { finish() }

        filter.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Mes scans", "Tous les agents", "Doublons et refus seulement"))
        filter.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) { render() }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) { render() }
        })

        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            render()
            // Journal à jour à l'ouverture (silencieux si le serveur est injoignable).
            runCatching { Sync.run(store, api) }
            render()
        }
    }

    private fun label(result: String): Pair<String, Int> = when (result) {
        "valid_entry" -> "ENTRÉE OK" to R.color.ok
        "fraud_duplicate" -> "DÉJÀ ENTRÉ" to R.color.warn
        "blacklisted" -> "BILLET BLOQUÉ" to R.color.ko
        else -> "REFUSÉ" to R.color.ko
    }

    private fun render() {
        val st = store.state()
        val me = store.userJson?.let { runCatching { JSONObject(it) }.getOrNull() }?.optString("name").orEmpty()
        val eventId = store.eventId
        val mode = filter.selectedItemPosition
        val q = search.text.toString().trim().lowercase()
        val rows = ArrayList<Row>()
        var entries = 0
        var dups = 0
        var refused = 0
        var shown = 0

        // Scans faits hors ligne, pas encore envoyés : en tête.
        val queue = store.queue()
        for (i in queue.length() - 1 downTo 0) {
            val o = queue.optJSONObject(i) ?: continue
            val code = codeHint(o.optString("passCode"))
            if (q.isNotEmpty() && !(code.lowercase().contains(q) || o.optString("gate").lowercase().contains(q))) continue
            if (mode == 2) continue
            rows.add(Row("EN ATTENTE D'ENVOI", "${fmtDate(o.optString("timestamp"))} · $code · ${o.optString("gate")} · hors ligne", R.color.warn))
            entries++
        }

        val logs = st?.optJSONArray("logs")
        if (logs != null) {
            for (i in 0 until logs.length()) {
                val o = logs.optJSONObject(i) ?: continue
                if (eventId.isNotBlank() && o.optString("eventId") != eventId) continue
                if (mode == 0 && me.isNotBlank() && o.optString("scannedBy") != me) continue
                val result = o.optString("result")
                if (mode == 2 && result == "valid_entry") continue
                val (name, color) = label(result)
                val holder = o.optString("holderName").let { if (it == "Inconnu") "" else it }
                val hay = (holder + " " + o.optString("passCode") + " " + o.optString("gate") + " " + o.optString("tierName") + " " + o.optString("notes")).lowercase()
                if (q.isNotEmpty() && !hay.contains(q)) continue
                when (result) { "valid_entry" -> entries++; "fraud_duplicate" -> dups++; else -> refused++ }
                shown++
                if (rows.size < 600) {
                    val sub = listOf(fmtDate(o.optString("timestamp")), o.optString("tierName").takeIf { it != "—" }, o.optString("passCode"), o.optString("gate"),
                        if (o.optBoolean("offlineSynced")) "hors ligne" else null, if (o.optBoolean("manual")) "saisie manuelle" else null)
                        .filterNotNull().filter { it.isNotBlank() }.joinToString(" · ")
                    rows.add(Row(if (holder.isBlank()) name else "$name — $holder", sub + if (result != "valid_entry") "\n" + o.optString("notes").removePrefix("Saisie manuelle — ") else "", color))
                }
            }
        }
        adapter.rows = rows
        empty.visibility = if (rows.isEmpty()) View.VISIBLE else View.GONE
        summary.text = "${fmtInt(entries + dups + refused)} scans · $entries entrées · $dups doublons · $refused refus" + if (shown > 600) " (600 plus récents affichés)" else ""
    }
}
