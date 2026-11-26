package cd.kolapass.scan

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.ListView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** 1.1 : choix de l'événement et du portique avant de commencer le scan. */
class ChoixActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api
    private lateinit var list: ListView
    private lateinit var gateSpinner: Spinner
    private lateinit var info: TextView
    private lateinit var adapter: RowAdapter

    private var startScan = true
    private var eventIds = listOf("")
    private var selected = 0
    private var gates = listOf<String>()
    private var firstBuild = true

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_choix)
        store = Store(this)
        api = Api(store)
        startScan = intent.getBooleanExtra("scan", true)

        list = findViewById(R.id.events)
        gateSpinner = findViewById(R.id.gateSpinner)
        info = findViewById(R.id.info)
        adapter = RowAdapter(this)
        list.adapter = adapter
        findViewById<TextView>(R.id.title).text = if (startScan) "1.1 Choix de l'événement" else "Choix de l'événement"
        findViewById<Button>(R.id.go).text = if (startScan) "Démarrer le scan" else "Enregistrer ce choix"
        findViewById<View>(R.id.back).setOnClickListener { finish() }
        findViewById<View>(R.id.refresh).setOnClickListener {
            lifecycleScope.launch {
                try { Sync.run(store, api) } catch (e: java.io.IOException) { Toast.makeText(this@ChoixActivity, "Serveur injoignable.", Toast.LENGTH_SHORT).show() }
                build()
            }
        }
        findViewById<View>(R.id.go).setOnClickListener { confirm() }
        list.onItemClickListener = AdapterView.OnItemClickListener { _, _, position, _ ->
            selected = position
            render()
            buildGates()
        }
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            build()
        }
    }

    private fun build() {
        val events = store.events()
        eventIds = listOf("") + events.map { it.optString("id") }
        if (firstBuild) { selected = eventIds.indexOf(store.eventId).coerceAtLeast(0); firstBuild = false }
        if (selected >= eventIds.size) selected = 0
        info.text = if (events.isEmpty()) "Aucun événement en cours. Touchez « Actualiser » (réseau requis)." else "Touchez l'événement à contrôler, puis le portique."
        render()
        buildGates()
    }

    private fun render() {
        val events = store.events()
        val rows = ArrayList<Row>()
        rows.add(Row(mark(0) + "Tous les événements", "Contrôler tous les billets du site", if (selected == 0) R.color.rose else 0))
        events.forEachIndexed { i, e ->
            val (entered, total) = store.counts(e.optString("id"))
            val sub = listOf(fmtDate(e.optString("eventDate")), e.optString("venue"), "${fmtInt(entered)}/${fmtInt(total)} entrés").filter { it.isNotBlank() }.joinToString(" · ")
            rows.add(Row(mark(i + 1) + e.optString("title"), sub, if (selected == i + 1) R.color.rose else 0))
        }
        adapter.rows = rows
    }

    private fun mark(i: Int) = if (i == selected) "● " else "○ "

    private fun buildGates() {
        gates = store.gateNames(eventIds.getOrElse(selected) { "" })
        gateSpinner.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, gates.map { "Porte : $it" })
        gateSpinner.setSelection(gates.indexOf(store.gate).coerceAtLeast(0))
    }

    private fun confirm() {
        val eventId = eventIds.getOrElse(selected) { "" }
        val gate = gates.getOrElse(gateSpinner.selectedItemPosition) { "Portique" }
        val reload = store.select(eventId, gate)
        // Passage à un portique VIP / VVIP (ou retour) : la liste des billets est rechargée en arrière-plan.
        if (reload) lifecycleScope.launch { runCatching { Sync.run(store, api) } }
        if (startScan) startActivity(Intent(this, ScanActivity::class.java))
        finish()
    }
}
