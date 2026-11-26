package cd.kolapass.scan

import android.content.Context
import android.content.Intent
import android.graphics.Typeface
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.TextView
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Ligne d'une liste : titre, détail et couleur (ressource) du titre ; 0 = couleur par défaut. */
data class Row(val title: String, val subtitle: String = "", val color: Int = 0)

/** Liste à deux lignes sans dépendance : le ListView ne crée que les lignes visibles (listes de milliers de billets). */
class RowAdapter(private val ctx: Context) : BaseAdapter() {
    var rows: List<Row> = emptyList()
        set(v) { field = v; notifyDataSetChanged() }

    override fun getCount() = rows.size
    override fun getItem(position: Int): Any = rows[position]
    override fun getItemId(position: Int) = position.toLong()

    override fun getView(position: Int, convertView: View?, parent: ViewGroup?): View {
        val v = convertView ?: LayoutInflater.from(ctx).inflate(android.R.layout.simple_list_item_2, parent, false)
        val r = rows[position]
        val t1 = v.findViewById<TextView>(android.R.id.text1)
        val t2 = v.findViewById<TextView>(android.R.id.text2)
        t1.text = r.title
        t1.textSize = 15f
        t1.setTypeface(null, Typeface.BOLD)
        t1.setTextColor(ContextCompat.getColor(ctx, if (r.color != 0) r.color else R.color.slate))
        t2.text = r.subtitle
        t2.textSize = 13f
        t2.setTextColor(0xFF475569.toInt())
        t2.visibility = if (r.subtitle.isBlank()) View.GONE else View.VISIBLE
        return v
    }
}

/** « 2026-11-26T11:09:00.000Z » → « 26/11/2026 12:09 » (heure du téléphone). */
fun fmtDate(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    return runCatching {
        val p = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        val d = p.parse(iso.take(19)) ?: return iso
        SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.FRANCE).format(d)
    }.getOrDefault(iso)
}

fun fmtTime(ms: Long): String = if (ms <= 0) "jamais" else SimpleDateFormat("HH:mm:ss", Locale.FRANCE).format(java.util.Date(ms))

/** 1234.5 → « 1 234,50 $ ». */
fun fmtMoney(v: Double): String = String.format(Locale.FRANCE, "%,.2f", v) + " $"

fun fmtInt(n: Int): String = String.format(Locale.FRANCE, "%,d", n)

/** Code abrégé comme chez le serveur : « E01-•••••••567 ». */
fun codeHint(code: String): String {
    val i = code.indexOf('-')
    return if (i < 0 || code.length - i <= 4) code else code.substring(0, i + 1) + "•".repeat(code.length - i - 4) + code.takeLast(3)
}

/** Retour à l'écran de connexion en vidant la pile d'écrans (le retour ne rouvre pas un écran sans session). */
fun goLogin(ctx: Context) {
    ctx.startActivity(Intent(ctx, LoginActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
}

/** Totaux d'un résumé du serveur : « totals » pour tous les événements, sinon l'événement demandé. */
fun pickSummary(sum: JSONObject?, eventId: String): JSONObject? {
    if (sum == null) return null
    if (eventId.isBlank()) return sum.optJSONObject("totals")
    val arr = sum.optJSONArray("events") ?: return null
    for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i)
        if (o != null && o.optString("id") == eventId) return o
    }
    return null
}
