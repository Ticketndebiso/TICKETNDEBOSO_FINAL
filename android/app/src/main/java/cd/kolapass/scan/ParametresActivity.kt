package cd.kolapass.scan

import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException

/** 2 : paramètres de l'application (signaux, durée des résultats, synchronisation, compte). */
class ParametresActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api
    private val resultChoices = listOf(2, 3, 5, 8)
    private val syncChoices = listOf(15, 30, 60, 120)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_parametres)
        store = Store(this)
        api = Api(store)

        findViewById<View>(R.id.back).setOnClickListener { finish() }

        val sound = findViewById<SwitchCompat>(R.id.sound)
        val vibrate = findViewById<SwitchCompat>(R.id.vibrate)
        val keepOn = findViewById<SwitchCompat>(R.id.keepOn)
        sound.isChecked = store.soundOn
        vibrate.isChecked = store.vibrateOn
        keepOn.isChecked = store.keepScreenOn
        val instant = findViewById<SwitchCompat>(R.id.instant)
        instant.isChecked = store.instantOn
        instant.setOnCheckedChangeListener { _, v -> store.instantOn = v }
        sound.setOnCheckedChangeListener { _, v -> store.soundOn = v }
        vibrate.setOnCheckedChangeListener { _, v -> store.vibrateOn = v }
        keepOn.setOnCheckedChangeListener { _, v -> store.keepScreenOn = v }

        bindSpinner(findViewById(R.id.resultSpinner), resultChoices, store.resultSeconds, { "$it secondes" }) { store.resultSeconds = it }
        bindSpinner(findViewById(R.id.syncSpinner), syncChoices, store.syncSeconds, { if (it < 60) "Toutes les $it secondes" else "Toutes les ${it / 60} minute(s)" }) { store.syncSeconds = it }

        findViewById<View>(R.id.testSignal).setOnClickListener { testSignal() }
        findViewById<View>(R.id.resync).setOnClickListener { resync() }
        findViewById<View>(R.id.logout).setOnClickListener { confirmLogout() }
        refreshInfo()
        lifecycleScope.launch {
            withContext(Dispatchers.IO) { store.load() }
            refreshInfo()
        }
    }

    private fun bindSpinner(sp: Spinner, values: List<Int>, current: Int, label: (Int) -> String, onPick: (Int) -> Unit) {
        sp.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, values.map(label))
        sp.setSelection(values.indexOf(current).coerceAtLeast(0))
        sp.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) { values.getOrNull(position)?.let(onPick) }
            override fun onNothingSelected(parent: AdapterView<*>?) {}
        }
    }

    private fun refreshInfo() {
        val user = store.userJson?.let { runCatching { JSONObject(it) }.getOrNull() }
        val version = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull() ?: "?"
        findViewById<TextView>(R.id.info).text = listOf(
            "Agent : ${user?.optString("name")?.ifBlank { null } ?: store.lastLogin}",
            "Serveur : ${store.serverUrl}",
            "Version de l'application : $version",
            "Dernière synchronisation : ${fmtTime(store.lastSync())}",
            "Billets en mémoire : ${fmtInt(store.counts("").second)}",
            "Scans en attente d'envoi : ${store.queueSize()}",
        ).joinToString("\n")
    }

    @Suppress("DEPRECATION")
    private fun testSignal() {
        runCatching { ToneGenerator(AudioManager.STREAM_MUSIC, 100).startTone(ToneGenerator.TONE_PROP_ACK, 200) }
        val v = getSystemService(Vibrator::class.java)
        if (v != null && v.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 120), -1)) else v.vibrate(longArrayOf(0, 120), -1)
        }
        Toast.makeText(this, "Test envoyé (selon le volume et le mode silencieux du téléphone).", Toast.LENGTH_SHORT).show()
    }

    private fun resync() {
        store.stateVersion = 0
        lifecycleScope.launch {
            try {
                val r = Sync.run(store, api)
                when {
                    r == null -> Toast.makeText(this@ParametresActivity, "Synchronisation déjà en cours.", Toast.LENGTH_SHORT).show()
                    r.code == 401 || r.code == 403 -> { store.cookie = null; goLogin(this@ParametresActivity); finish() }
                    else -> Toast.makeText(this@ParametresActivity, "Liste des billets mise à jour.", Toast.LENGTH_SHORT).show()
                }
            } catch (e: IOException) {
                Toast.makeText(this@ParametresActivity, "Serveur injoignable : la liste actuelle est conservée.", Toast.LENGTH_LONG).show()
            }
            refreshInfo()
        }
    }

    private fun confirmLogout() {
        val pending = store.queueSize()
        AlertDialog.Builder(this)
            .setTitle("Se déconnecter ?")
            .setMessage(if (pending > 0) "$pending scan(s) hors ligne n'ont pas encore été envoyés. Ils seront envoyés à la prochaine connexion sur ce téléphone." else "Vous devrez saisir à nouveau votre mot de passe.")
            .setPositiveButton("Déconnexion") { _, _ ->
                lifecycleScope.launch {
                    runCatching { withContext(Dispatchers.IO) { api.call("POST", "/api/auth/logout") } }
                    store.logout()
                    goLogin(this@ParametresActivity)
                    finish()
                }
            }
            .setNegativeButton("Annuler", null)
            .show()
    }
}
