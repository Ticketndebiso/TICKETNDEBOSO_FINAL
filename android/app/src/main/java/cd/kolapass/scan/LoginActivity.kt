package cd.kolapass.scan

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

class LoginActivity : AppCompatActivity() {
    private lateinit var store: Store
    private lateinit var api: Api

    private lateinit var server: EditText
    private lateinit var login: EditText
    private lateinit var password: EditText
    private lateinit var otpLayout: View
    private lateinit var otp: EditText
    private lateinit var changeBlock: View
    private lateinit var newPassword: EditText
    private lateinit var confirmPassword: EditText
    private lateinit var error: TextView
    private lateinit var submit: Button
    private lateinit var progress: ProgressBar

    /** true quand le serveur exige le remplacement du mot de passe provisoire. */
    private var mustChange = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_login)
        store = Store(this)
        api = Api(store)

        server = findViewById(R.id.server)
        login = findViewById(R.id.login)
        password = findViewById(R.id.password)
        otpLayout = findViewById(R.id.otpLayout)
        otp = findViewById(R.id.otp)
        changeBlock = findViewById(R.id.changeBlock)
        newPassword = findViewById(R.id.newPassword)
        confirmPassword = findViewById(R.id.confirmPassword)
        error = findViewById(R.id.error)
        submit = findViewById(R.id.submit)
        progress = findViewById(R.id.progress)

        server.setText(store.serverUrl)
        login.setText(store.lastLogin)
        submit.setOnClickListener { onSubmit() }
        password.setOnEditorActionListener { _, id, _ ->
            if (id == EditorInfo.IME_ACTION_DONE) { onSubmit(); true } else false
        }

        // Session encore valide : on passe à l'accueil (la caméra ne s'ouvre qu'avec « Commencer le scan »).
        if (store.cookie != null && store.serverUrl.isNotBlank()) checkSession()
    }

    private fun checkSession() {
        busy(true)
        lifecycleScope.launch {
            val res = runCatching { withContext(Dispatchers.IO) { api.call("GET", "/api/auth/me") } }.getOrNull()
            busy(false)
            when {
                res == null -> if (store.hasState) openScanner() // hors ligne : on garde la session locale
                res.ok && res.body.optJSONObject("user")?.optBoolean("mustSetup2fa") == true -> {
                    store.cookie = null
                    showError("La double authentification est obligatoire pour votre compte : activez-la d'abord depuis le site web (espace /pro), puis reconnectez-vous ici.")
                }
                res.ok && res.body.optJSONObject("user")?.optBoolean("mustChangePassword") == true -> {
                    showChange()
                }
                res.ok -> { store.userJson = res.body.optJSONObject("user")?.toString(); openScanner() }
                else -> store.cookie = null
            }
        }
    }

    private fun normalizeUrl(raw: String): String {
        var s = raw.trim().trimEnd('/')
        if (s.isBlank()) return s
        if (!s.startsWith("http://", true) && !s.startsWith("https://", true)) s = "https://$s"
        return s
    }

    private fun onSubmit() {
        hideError()
        val url = normalizeUrl(server.text.toString())
        val id = login.text.toString().trim().lowercase()
        val pwd = password.text.toString()
        if (url.isBlank()) return showError("Indiquez l'adresse du serveur.")
        if (id.isBlank() || pwd.isBlank()) return showError("Identifiant et mot de passe obligatoires.")
        if (mustChange) return changePassword(pwd)

        // HTTP (non chiffré) refusé sur Internet : mots de passe et données des billets circuleraient en clair.
        // Il reste permis pour un serveur du réseau local du site (ex. http://192.168.1.20:3000).
        if (url.startsWith("http://", true) && !isLocal(url)) {
            return showError("Adresse non sécurisée refusée : utilisez https:// (ex. https://billets.mondomaine.cd). Le http:// n'est accepté que pour un serveur du réseau local (192.168.x.x, 10.x.x.x).")
        }
        if (url.startsWith("http://", true)) {
            AlertDialog.Builder(this)
                .setTitle("Connexion non chiffrée")
                .setMessage("Serveur du réseau local en http:// : le mot de passe circule en clair sur le Wi-Fi. À n'utiliser que sur un réseau de confiance. Continuer ?")
                .setPositiveButton("Continuer") { _, _ -> doLogin(url, id, pwd) }
                .setNegativeButton("Annuler", null)
                .show()
        } else doLogin(url, id, pwd)
    }

    private fun isLocal(url: String): Boolean {
        val host = Regex("^https?://\\[?([^/\\]]+?)\\]?(:\\d+)?(/|$)", RegexOption.IGNORE_CASE).find(url)?.groupValues?.get(1) ?: return false
        val h = host.lowercase()
        // Nom sans point (ex. http://nas:3000), domaines réservés aux réseaux privés, IPv6 locale
        if (h.contains(':')) return h == "::1" || h.startsWith("fe80:") || h.startsWith("fd") || h.startsWith("fc") // IPv6
        if (!h.contains('.') || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home") || h.endsWith(".internal") || h.endsWith(".home.arpa")) return true
        val ip = Regex("^(\\d{1,3})\\.(\\d{1,3})\\.\\d{1,3}\\.\\d{1,3}$").find(h) ?: return false
        val a = ip.groupValues[1].toInt(); val b = ip.groupValues[2].toInt()
        return a == 127 || a == 10 || (a == 192 && b == 168) || (a == 172 && b in 16..31) || (a == 100 && b in 64..127)
    }

    private fun doLogin(url: String, id: String, pwd: String) {
        if (url != store.serverUrl) {
            val pending = store.queue().length()
            if (pending > 0 && store.serverUrl.isNotBlank()) {
                return showError("$pending scan(s) hors ligne n'ont pas encore été envoyés à ${store.serverUrl}. Reconnectez-vous d'abord à ce serveur pour les synchroniser, puis changez d'adresse.")
            }
            store.logout(); store.serverUrl = url
        }
        server.setText(url)
        store.lastLogin = id
        busy(true)
        lifecycleScope.launch {
            val res = runCatching {
                val body = JSONObject().put("login", id).put("password", pwd)
                val code = otp.text.toString().trim()
                if (otpLayout.visibility == View.VISIBLE && code.isNotEmpty()) body.put("otp", code)
                withContext(Dispatchers.IO) { api.call("POST", "/api/auth/login", body) }
            }
            busy(false)
            res.onFailure { showError("Serveur injoignable : vérifiez l'adresse et le réseau (Wi-Fi / données).\n(${it.message})") }
            res.onSuccess { r ->
                if (!r.ok && r.body.optBoolean("needOtp")) {
                    // Compte protégé par la double authentification : code de l'application d'authentification.
                    val first = otpLayout.visibility != View.VISIBLE
                    otpLayout.visibility = View.VISIBLE
                    otp.setText(""); otp.requestFocus()
                    return@onSuccess showError(if (first) "Saisissez le code à 6 chiffres de votre application d'authentification." else r.error)
                }
                if (!r.ok) return@onSuccess showError(r.error)
                val user = r.body.optJSONObject("user")
                if (user == null) return@onSuccess showError("Réponse inattendue du serveur.")
                if (user.optBoolean("mustSetup2fa")) {
                    store.cookie = null
                    return@onSuccess showError("La double authentification est obligatoire pour votre compte : activez-la d'abord depuis le site web (espace /pro), puis reconnectez-vous ici.")
                }
                if (user.optBoolean("mustChangePassword")) showChange()
                else { store.userJson = user.toString(); openScanner() }
            }
        }
    }

    private fun showChange() {
        mustChange = true
        changeBlock.visibility = View.VISIBLE
        submit.text = "Enregistrer et continuer"
        newPassword.requestFocus()
    }

    private fun changePassword(current: String) {
        val np = newPassword.text.toString()
        if (np.length < 10) return showError("Le nouveau mot de passe doit faire au moins 10 caractères.")
        if (np != confirmPassword.text.toString()) return showError("Les deux mots de passe ne correspondent pas.")
        busy(true)
        lifecycleScope.launch {
            val res = runCatching {
                withContext(Dispatchers.IO) {
                    // Session absente (ex. appli relancée) : on se reconnecte d'abord.
                    if (store.cookie == null) {
                        val l = api.call("POST", "/api/auth/login", JSONObject().put("login", login.text.toString().trim().lowercase()).put("password", current))
                        if (!l.ok) return@withContext l
                    }
                    api.call("POST", "/api/auth/password", JSONObject().put("currentPassword", current).put("newPassword", np))
                }
            }
            busy(false)
            res.onFailure { showError("Serveur injoignable (${it.message}).") }
            res.onSuccess { r ->
                if (!r.ok) return@onSuccess showError(r.error)
                store.userJson = r.body.optJSONObject("user")?.toString()
                mustChange = false
                openScanner()
            }
        }
    }

    private fun openScanner() {
        startActivity(Intent(this, HomeActivity::class.java))
        finish()
    }

    private fun busy(b: Boolean) {
        progress.visibility = if (b) View.VISIBLE else View.GONE
        submit.isEnabled = !b
    }

    private fun showError(msg: String) {
        error.text = msg
        error.visibility = View.VISIBLE
    }

    private fun hideError() { error.visibility = View.GONE }
}
