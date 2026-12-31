package id.hsri.absensi

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.floor
import kotlin.math.round

object HsriReminderHelper {
  const val PREFS_NAME = "hsri_reminder_prefs"
  const val CHANNEL_CHECKIN = "hsri_checkin_channel"
  const val CHANNEL_CONFIRM = "hsri_confirm_channel"
  const val NOTIF_ID_CHECKIN = 4101
  const val NOTIF_ID_CONFIRM = 4102

  const val REQ_DAILY_ALARM = 7101
  const val REQ_FOLLOWUP_ALARM = 7102
  const val REQ_CONTENT_TAP = 7201
  const val REQ_ACTION_REPLY = 7202
  const val REQ_ACTION_PRESET_1 = 7203
  const val REQ_ACTION_PRESET_2 = 7204
  const val REQ_ACTION_SKIP = 7205

  const val KEY_REMOTE_REPLY = "hsri_reply_text"

  const val ACTION_DAILY_PING = "id.hsri.absensi.ACTION_DAILY_PING"
  const val ACTION_FOLLOWUP_PING = "id.hsri.absensi.ACTION_FOLLOWUP_PING"
  const val ACTION_REPLY = "id.hsri.absensi.ACTION_REPLY"
  const val ACTION_QUICK_SAVE = "id.hsri.absensi.ACTION_QUICK_SAVE"
  const val ACTION_SKIP_TODAY = "id.hsri.absensi.ACTION_SKIP_TODAY"
  const val ACTION_TEST_PING = "id.hsri.absensi.ACTION_TEST_PING"

  const val EXTRA_DATE = "extra_date"
  const val EXTRA_TIME = "extra_time"
  const val EXTRA_IS_FOLLOWUP = "extra_is_followup"
  const val EXTRA_REPLY_TEXT = "extra_reply_text"

  private const val DB_FILE = "absensi_hsri_db.json"
  private const val PENDING_FILE = "pending_notif_sync.json"
  private const val PREF_CHAT_HISTORY = "notif_chat_history"

  private val BUILTIN_HOLIDAYS = mapOf(
    "2025-01-01" to "Tahun Baru Masehi",
    "2025-01-27" to "Isra Mikraj",
    "2025-01-29" to "Tahun Baru Imlek",
    "2025-03-29" to "Hari Suci Nyepi",
    "2025-03-31" to "Idul Fitri 1446 H",
    "2025-04-01" to "Idul Fitri 1446 H",
    "2025-04-18" to "Wafat Yesus Kristus",
    "2025-05-01" to "Hari Buruh Internasional",
    "2025-05-12" to "Hari Raya Waisak",
    "2025-05-29" to "Kenaikan Yesus Kristus",
    "2025-06-01" to "Hari Lahir Pancasila",
    "2025-06-06" to "Idul Adha 1446 H",
    "2025-06-27" to "Tahun Baru Islam",
    "2025-08-17" to "Hari Kemerdekaan RI",
    "2025-09-05" to "Maulid Nabi Muhammad SAW",
    "2025-12-25" to "Hari Raya Natal",
    "2026-01-01" to "Tahun Baru Masehi",
    "2026-01-16" to "Isra Mikraj",
    "2026-02-17" to "Tahun Baru Imlek",
    "2026-03-19" to "Hari Suci Nyepi",
    "2026-03-21" to "Idul Fitri 1447 H",
    "2026-03-22" to "Idul Fitri 1447 H",
    "2026-04-03" to "Wafat Yesus Kristus",
    "2026-05-01" to "Hari Buruh Internasional",
    "2026-05-14" to "Kenaikan Yesus Kristus",
    "2026-05-27" to "Idul Adha 1447 H",
    "2026-05-31" to "Hari Raya Waisak",
    "2026-06-01" to "Hari Lahir Pancasila",
    "2026-06-16" to "Tahun Baru Islam",
    "2026-08-17" to "Hari Kemerdekaan RI",
    "2026-08-25" to "Maulid Nabi Muhammad SAW",
    "2026-12-25" to "Hari Raya Natal",
    "2027-01-01" to "Tahun Baru Masehi",
    "2027-01-05" to "Isra Mikraj",
    "2027-02-06" to "Tahun Baru Imlek",
    "2027-03-09" to "Hari Suci Nyepi",
    "2027-03-10" to "Idul Fitri 1448 H",
    "2027-03-11" to "Idul Fitri 1448 H",
    "2027-03-26" to "Wafat Yesus Kristus",
    "2027-05-01" to "Hari Buruh Internasional",
    "2027-05-06" to "Kenaikan Yesus Kristus",
    "2027-05-17" to "Idul Adha 1448 H",
    "2027-05-20" to "Hari Raya Waisak",
    "2027-06-01" to "Hari Lahir Pancasila",
    "2027-06-06" to "Tahun Baru Islam",
    "2027-08-15" to "Maulid Nabi Muhammad SAW",
    "2027-08-17" to "Hari Kemerdekaan RI",
    "2027-12-25" to "Hari Raya Natal"
  )

  data class LocalSettings(
    val tarifBiasa: Double = 17000.0,
    val tarifLibur: Double = 21000.0,
    val jamMasuk: String = "07:30",
    val mulaiOt: String = "17:00",
    val istirahatLiburMenit: Int = 60,
    val roundingMode: String = "floor_hour",
    val defaultShift: String = "x1",
    val defaultPulang: String = "21:00"
  )

  sealed class ParsedReply {
    data class Checkout(val timeHHMM: String) : ParsedReply()
    data class DirectHours(val hours: Double) : ParsedReply()
    data class Absence(val code: String, val label: String, val note: String) : ParsedReply()
    object SkipToday : ParsedReply()
    object Unrecognized : ParsedReply()
  }

  fun todayIso(): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
    return sdf.format(Calendar.getInstance().time)
  }

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    val checkin = NotificationChannel(
      CHANNEL_CHECKIN,
      "Pengingat Pulang & Lembur",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Notifikasi harian ala WhatsApp untuk balas jam pulang langsung."
      enableVibration(true)
    }

    val confirm = NotificationChannel(
      CHANNEL_CONFIRM,
      "Konfirmasi Catatan",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Konfirmasi ringkas setelah lembur tersimpan."
      setSound(null, null)
    }

    mgr.createNotificationChannel(checkin)
    mgr.createNotificationChannel(confirm)
  }

  fun hasNotificationPermission(context: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        context,
        android.Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }
  }

  private fun prefs(context: Context) =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun saveConfig(
    context: Context,
    enabled: Boolean,
    hour: Int,
    minute: Int,
    followupEnabled: Boolean,
    followupMinutes: Int
  ) {
    prefs(context).edit()
      .putBoolean("enabled", enabled)
      .putInt("hour", hour.coerceIn(0, 23))
      .putInt("minute", minute.coerceIn(0, 59))
      .putBoolean("followup_enabled", followupEnabled)
      .putInt("followup_minutes", followupMinutes.coerceIn(15, 180))
      .apply()

    if (enabled) {
      scheduleDailyAlarm(context)
    } else {
      cancelDailyAlarm(context)
      cancelFollowupAlarm(context)
      cancelCheckinNotification(context)
    }
  }

  fun isEnabled(context: Context): Boolean = prefs(context).getBoolean("enabled", true)
  fun getHour(context: Context): Int = prefs(context).getInt("hour", 21)
  fun getMinute(context: Context): Int = prefs(context).getInt("minute", 0)
  fun isFollowupEnabled(context: Context): Boolean =
    prefs(context).getBoolean("followup_enabled", true)
  fun getFollowupMinutes(context: Context): Int =
    prefs(context).getInt("followup_minutes", 45)
  fun isSnoozedToday(context: Context, dateStr: String): Boolean =
    prefs(context).getString("snoozed_date", null) == dateStr

  fun setSnoozedToday(context: Context, dateStr: String) {
    prefs(context).edit().putString("snoozed_date", dateStr).apply()
  }

  fun saveRemoteAiConfig(
    context: Context,
    enabled: Boolean,
    endpoint: String,
    apiKey: String,
    model: String
  ) {
    prefs(context).edit()
      .putBoolean("remote_ai_enabled", enabled)
      .putString("remote_ai_endpoint", endpoint.trim())
      .putString("remote_ai_key", apiKey.trim())
      .putString("remote_ai_model", model.trim().ifEmpty { "qwen3-4b-instruct-2507" })
      .apply()
  }

  fun isRemoteAiReady(context: Context): Boolean {
    val p = prefs(context)
    return p.getBoolean("remote_ai_enabled", false) &&
      !p.getString("remote_ai_endpoint", "").isNullOrBlank()
  }

  fun resetChatThread(context: Context, greeting: String) {
    val arr = JSONArray()
    arr.put(
      JSONObject().apply {
        put("fromUser", false)
        put("text", greeting)
        put("ts", System.currentTimeMillis())
      }
    )
    prefs(context).edit().putString(PREF_CHAT_HISTORY, arr.toString()).apply()
  }

  fun appendChatMessage(context: Context, fromUser: Boolean, text: String) {
    val arr = readChatHistory(context)
    arr.put(
      JSONObject().apply {
        put("fromUser", fromUser)
        put("text", text.take(480))
        put("ts", System.currentTimeMillis())
      }
    )
    val trimmed = JSONArray()
    val start = (arr.length() - 6).coerceAtLeast(0)
    for (i in start until arr.length()) {
      trimmed.put(arr.getJSONObject(i))
    }
    prefs(context).edit().putString(PREF_CHAT_HISTORY, trimmed.toString()).apply()
  }

  private fun readChatHistory(context: Context): JSONArray {
    return try {
      val raw = prefs(context).getString(PREF_CHAT_HISTORY, "[]") ?: "[]"
      JSONArray(raw)
    } catch (_: Exception) {
      JSONArray()
    }
  }

  fun scheduleDailyAlarm(context: Context) {
    if (!isEnabled(context)) return
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_DAILY_PING
    }
    val pi = PendingIntent.getBroadcast(
      context,
      REQ_DAILY_ALARM,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val cal = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, getHour(context))
      set(Calendar.MINUTE, getMinute(context))
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
      if (timeInMillis <= System.currentTimeMillis() + 5_000L) {
        add(Calendar.DAY_OF_YEAR, 1)
      }
    }

    scheduleWakeup(am, cal.timeInMillis, pi)
  }

  fun cancelDailyAlarm(context: Context) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_DAILY_PING
    }
    val pi = PendingIntent.getBroadcast(
      context,
      REQ_DAILY_ALARM,
      intent,
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
    )
    if (pi != null) am.cancel(pi)
  }

  fun scheduleFollowupAlarm(context: Context, dateStr: String) {
    if (!isEnabled(context) || !isFollowupEnabled(context)) return
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_FOLLOWUP_PING
      putExtra(EXTRA_DATE, dateStr)
    }
    val pi = PendingIntent.getBroadcast(
      context,
      REQ_FOLLOWUP_ALARM,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val triggerMs = System.currentTimeMillis() + getFollowupMinutes(context) * 60_000L
    scheduleWakeup(am, triggerMs, pi)
  }

  fun cancelFollowupAlarm(context: Context) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_FOLLOWUP_PING
    }
    val pi = PendingIntent.getBroadcast(
      context,
      REQ_FOLLOWUP_ALARM,
      intent,
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
    )
    if (pi != null) am.cancel(pi)
  }

  private fun scheduleWakeup(am: AlarmManager, triggerMs: Long, pi: PendingIntent) {
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
      } else {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
      }
    } catch (_: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
    }
  }

  fun cancelCheckinNotification(context: Context) {
    NotificationManagerCompat.from(context).cancel(NOTIF_ID_CHECKIN)
  }

  private fun readDbJson(context: Context): JSONObject? {
    return try {
      val f = File(context.filesDir, DB_FILE)
      if (!f.exists()) return null
      JSONObject(f.readText(Charsets.UTF_8))
    } catch (_: Exception) {
      null
    }
  }

  private fun loadSettings(db: JSONObject?): LocalSettings {
    val s = db?.optJSONObject("settings") ?: return LocalSettings()
    return LocalSettings(
      tarifBiasa = s.optDouble("tarif_ot_biasa", 17000.0),
      tarifLibur = s.optDouble("tarif_ot_libur", 21000.0),
      jamMasuk = s.optString("jam_masuk_normal", "07:30"),
      mulaiOt = s.optString("jam_pulang_mulai_ot", "17:00"),
      istirahatLiburMenit = s.optInt("istirahat_libur_menit", 60),
      roundingMode = s.optString("rounding_mode", "floor_hour"),
      defaultShift = s.optString("default_shift", "x1"),
      defaultPulang = s.optString("default_jam_pulang", "21:00")
    )
  }

  fun learnTypicalCheckout(context: Context): String {
    val db = readDbJson(context)
    val settings = loadSettings(db)
    val entries = db?.optJSONObject("entries") ?: return settings.defaultPulang
    val counts = mutableMapOf<String, Int>()
    val keys = entries.keys()
    while (keys.hasNext()) {
      val k = keys.next()
      val e = entries.optJSONObject(k) ?: continue
      if (e.optDouble("ot_biasa", 0.0) > 0.0) {
        val out = e.optString("jam_pulang", "")
        if (out.matches(Regex("^\\d{2}:\\d{2}$"))) {
          counts[out] = (counts[out] ?: 0) + 1
        }
      }
    }
    return counts.maxByOrNull { it.value }?.key ?: settings.defaultPulang
  }

  fun isDateLogged(context: Context, dateStr: String): Boolean {
    val db = readDbJson(context)
    if (db?.optJSONObject("entries")?.has(dateStr) == true) return true
    val pending = readPendingArray(context)
    for (i in 0 until pending.length()) {
      if (pending.optJSONObject(i)?.optString("date") == dateStr) return true
    }
    return false
  }

  fun isHolidayOrWeekend(context: Context, dateStr: String): Pair<Boolean, String?> {
    BUILTIN_HOLIDAYS[dateStr]?.let { return true to it }
    val db = readDbJson(context)
    val custom = db?.optJSONArray("custom_holidays")
    if (custom != null) {
      for (i in 0 until custom.length()) {
        val item = custom.optJSONObject(i) ?: continue
        if (item.optString("date") == dateStr) {
          return true to item.optString("name", "Hari Libur")
        }
      }
    }
    val parts = dateStr.split("-")
    if (parts.size == 3) {
      val cal = Calendar.getInstance().apply {
        set(parts[0].toInt(), parts[1].toInt() - 1, parts[2].toInt())
      }
      val dow = cal.get(Calendar.DAY_OF_WEEK)
      if (dow == Calendar.SATURDAY) return true to "Sabtu"
      if (dow == Calendar.SUNDAY) return true to "Minggu"
    }
    return false to null
  }

  private fun parseMinutes(hhmm: String): Int {
    val p = hhmm.split(":")
    val h = p.getOrNull(0)?.toIntOrNull() ?: 0
    val m = p.getOrNull(1)?.toIntOrNull() ?: 0
    return h * 60 + m
  }

  private fun roundOt(minutes: Int, mode: String): Double {
    if (minutes <= 0) return 0.0
    val hours = minutes / 60.0
    return when (mode) {
      "half_hour" -> floor(hours * 2.0 + 1e-9) / 2.0
      "nearest_hour" -> round(hours)
      else -> floor(hours + 1e-9)
    }
  }

  fun calculateOt(context: Context, dateStr: String, jamPulang: String): Triple<Double, Double, Boolean> {
    val db = readDbJson(context)
    val s = loadSettings(db)
    val (isHol, _) = isHolidayOrWeekend(context, dateStr)
    val inMin = parseMinutes(s.jamMasuk)
    var outMin = parseMinutes(jamPulang)
    if (outMin < inMin) outMin += 1440

    val hours = if (isHol) {
      val gross = outMin - inMin
      val ded = if (gross > 240) s.istirahatLiburMenit else 0
      roundOt(gross - ded, s.roundingMode)
    } else {
      val startMin = parseMinutes(s.mulaiOt)
      val eff = if (outMin >= 1440 && startMin < inMin) startMin + 1440 else startMin
      roundOt(outMin - eff, s.roundingMode)
    }
    val rate = if (isHol) s.tarifLibur else s.tarifBiasa
    return Triple(hours, hours * rate, isHol)
  }

  private fun addOneHour(hhmm: String): String {
    val mins = (parseMinutes(hhmm) + 60) % 1440
    return String.format(Locale.US, "%02d:%02d", mins / 60, mins % 60)
  }

  fun formatRp(amount: Double): String {
    val rounded = amount.toLong()
    val raw = kotlin.math.abs(rounded).toString()
    val sb = StringBuilder()
    raw.reversed().forEachIndexed { i, ch ->
      if (i > 0 && i % 3 == 0) sb.append('.')
      sb.append(ch)
    }
    return "Rp ${sb.reverse()}"
  }

  fun formatHours(h: Double): String {
    return if (h == floor(h)) h.toInt().toString() else String.format(Locale.US, "%.1f", h)
  }

  private fun formatDateLabel(dateStr: String): String {
    val parts = dateStr.split("-")
    if (parts.size != 3) return dateStr
    val months = arrayOf("Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des")
    val mIdx = (parts[1].toIntOrNull() ?: 1).coerceIn(1, 12) - 1
    val d = parts[2].toIntOrNull() ?: 1
    return "$d ${months[mIdx]}"
  }

  fun showCheckinNotification(
    context: Context,
    dateStr: String,
    isFollowup: Boolean,
    isTest: Boolean = false
  ) {
    val (isHol, holName) = isHolidayOrWeekend(context, dateStr)
    val typical = learnTypicalCheckout(context)
    val preset1 = if (isHol) "18:30" else typical
    val (p1Hours, p1Pay, _) = calculateOt(context, dateStr, preset1)
    val greeting = when {
      isHol -> "${holName ?: "Akhir pekan"} — masuk lembur? Balas bebas (mis. '18:30', 'libur') atau tanya AI apa saja!"
      isFollowup -> "Jangan lupa catat lembur hari ini. Balas jam pulang atau tanya AI langsung di sini!"
      else -> "Pulang jam berapa hari ini? Biasanya $typical (${formatHours(p1Hours)}j · +${formatRp(p1Pay)}). Balas bebas seperti chat WhatsApp!"
    }
    resetChatThread(context, greeting)
    postChatNotification(
      context = context,
      dateStr = dateStr,
      statusSubtitle = if (isTest) "Pratinjau AI Chat" else if (isFollowup) "Pengingat terakhir" else if (isRemoteAiReady(context)) "Qwen3-4B · Siap balas" else "Mode offline"
    )
  }

  fun postChatNotification(
    context: Context,
    dateStr: String,
    statusSubtitle: String = ""
  ) {
    ensureChannels(context)
    if (!hasNotificationPermission(context)) return
    val notif = buildChatNotification(
      context = context,
      dateStr = dateStr,
      titleFallback = "HSRI OT AI",
      isFollowup = false,
      isTest = false,
      statusSubtitle = statusSubtitle
    )
    try {
      NotificationManagerCompat.from(context).notify(NOTIF_ID_CHECKIN, notif)
    } catch (_: SecurityException) {
      // Guard if revoked at runtime
    }
  }

  fun buildChatNotification(
    context: Context,
    dateStr: String,
    titleFallback: String,
    isFollowup: Boolean,
    isTest: Boolean,
    statusSubtitle: String
  ): Notification {
    ensureChannels(context)
    val (isHol, _) = isHolidayOrWeekend(context, dateStr)
    val typical = learnTypicalCheckout(context)
    val preset1 = if (isHol) "18:30" else typical
    val preset2 = if (isHol) "SKIP" else addOneHour(typical)

    val openIntent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val contentPi = PendingIntent.getActivity(
      context,
      REQ_CONTENT_TAP,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val mePerson = Person.Builder().setName("Anda").build()
    val aiPerson = Person.Builder().setName("HSRI OT AI").build()
    val style = NotificationCompat.MessagingStyle(mePerson)
      .setConversationTitle(titleFallback)
      .setGroupConversation(false)

    val hist = readChatHistory(context)
    if (hist.length() == 0) {
      style.addMessage("Pulang jam berapa hari ini? Balas bebas di sini!", System.currentTimeMillis(), aiPerson)
    } else {
      for (i in 0 until hist.length()) {
        val m = hist.optJSONObject(i) ?: continue
        val text = m.optString("text", "")
        val ts = m.optLong("ts", System.currentTimeMillis())
        val sender = if (m.optBoolean("fromUser", false)) mePerson else aiPerson
        style.addMessage(text, ts, sender)
      }
    }

    val remoteInput = RemoteInput.Builder(KEY_REMOTE_REPLY)
      .setLabel("Balas bebas ke AI (mis. 9, abis isya, tanya gaji)...")
      .build()

    val replyIntent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_REPLY
      putExtra(EXTRA_DATE, dateStr)
    }
    val mutFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
    val replyPi = PendingIntent.getBroadcast(
      context,
      REQ_ACTION_REPLY,
      replyIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or mutFlag
    )
    val replyAction = NotificationCompat.Action.Builder(0, "Balas", replyPi)
      .addRemoteInput(remoteInput)
      .setAllowGeneratedReplies(false)
      .build()

    val p1Intent = Intent(context, HsriReminderReceiver::class.java).apply {
      action = ACTION_QUICK_SAVE
      putExtra(EXTRA_DATE, dateStr)
      putExtra(EXTRA_TIME, preset1)
    }
    val p1Pi = PendingIntent.getBroadcast(
      context,
      REQ_ACTION_PRESET_1,
      p1Intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val p1Action = NotificationCompat.Action.Builder(0, preset1, p1Pi).build()

    val secondAction = if (preset2 == "SKIP") {
      val skipIntent = Intent(context, HsriReminderReceiver::class.java).apply {
        action = ACTION_SKIP_TODAY
        putExtra(EXTRA_DATE, dateStr)
      }
      val skipPi = PendingIntent.getBroadcast(
        context,
        REQ_ACTION_SKIP,
        skipIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      NotificationCompat.Action.Builder(0, "Libur", skipPi).build()
    } else {
      val p2Intent = Intent(context, HsriReminderReceiver::class.java).apply {
        action = ACTION_QUICK_SAVE
        putExtra(EXTRA_DATE, dateStr)
        putExtra(EXTRA_TIME, preset2)
      }
      val p2Pi = PendingIntent.getBroadcast(
        context,
        REQ_ACTION_PRESET_2,
        p2Intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      NotificationCompat.Action.Builder(0, preset2, p2Pi).build()
    }

    val builder = NotificationCompat.Builder(context, CHANNEL_CHECKIN)
      .setSmallIcon(R.drawable.ic_stat_hsri)
      .setColor(0xFF79E4C1.toInt())
      .setStyle(style)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_MESSAGE)
      .setAutoCancel(false)
      .setOnlyAlertOnce(false)
      .setContentIntent(contentPi)
      .addAction(replyAction)
      .addAction(p1Action)
      .addAction(secondAction)

    if (statusSubtitle.isNotEmpty()) {
      builder.setSubText(statusSubtitle)
    } else if (isFollowup) {
      builder.setSubText("Pengingat terakhir hari ini")
    } else if (isTest) {
      builder.setSubText("Pratinjau")
    }

    return builder.build()
  }

  fun handleNaturalReplyViaQwen(context: Context, dateStr: String, userText: String): String {
    val p = prefs(context)
    val endpoint = p.getString("remote_ai_endpoint", "")?.trim().orEmpty()
    val apiKey = p.getString("remote_ai_key", "")?.trim().orEmpty()
    val model = p.getString("remote_ai_model", "qwen3-4b-instruct-2507")?.trim().orEmpty()
    if (endpoint.isEmpty()) throw IllegalStateException("URL server belum diatur")

    val db = readDbJson(context)
    val s = loadSettings(db)
    val (isHol, holName) = isHolidayOrWeekend(context, dateStr)
    val gajiPokok = db?.optJSONObject("settings")?.optDouble("gaji_pokok", 3300000.0) ?: 3300000.0

    val sysPrompt = buildString {
      append("Asisten HSRI OT Bahasa Indonesia. Jawab sangat singkat (maks 2 kalimat). ")
      append("Tanggal $dateStr (${if (isHol) holName ?: "libur" else "hari kerja"}). ")
      append("Gaji pokok ${formatRp(gajiPokok)}, OT biasa ${formatRp(s.tarifBiasa)}/j, libur ${formatRp(s.tarifLibur)}/j. ")
      append("Jika user lapor jam pulang (termasuk kiasan: magrib=18:00, isya=20:00, setengah 10=21:30), balas HANYA: SAVE|HH:MM. ")
      append("Jika lapor jumlah jam OT: HOURS|angka. ")
      append("Jika sakit/izin/skd/alfa: STATUS|KODE|alasan. ")
      append("Jika libur/tidak masuk: SKIP. Selain itu jawab normal.")
    }

    val messages = JSONArray().apply {
      put(JSONObject().put("role", "system").put("content", sysPrompt))
      put(JSONObject().put("role", "user").put("content", userText.take(300)))
    }
    val reqBody = JSONObject().apply {
      put("model", model.ifEmpty { "qwen3-4b-instruct-2507" })
      put("messages", messages)
      put("max_tokens", 120)
      put("temperature", 0.35)
      put("stream", false)
    }.toString()

    val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
      requestMethod = "POST"
      connectTimeout = 15_000
      readTimeout = 70_000
      doOutput = true
      setRequestProperty("Content-Type", "application/json")
      if (apiKey.isNotEmpty()) {
        setRequestProperty("Authorization", "Bearer $apiKey")
      }
    }

    try {
      conn.outputStream.use { it.write(reqBody.toByteArray(Charsets.UTF_8)) }
      val code = conn.responseCode
      if (code !in 200..299) {
        throw IllegalStateException("HTTP $code")
      }
      val rawResp = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
      val json = JSONObject(rawResp)
      val reply = json.optJSONArray("choices")
        ?.optJSONObject(0)
        ?.optJSONObject("message")
        ?.optString("content", "")
        ?.trim()
        .orEmpty()
      if (reply.isEmpty()) throw IllegalStateException("Jawaban kosong")

      // Execute structured AI tool outputs directly from notification reply!
      Regex("^SAVE\\|(\\d{1,2}:\\d{2})", RegexOption.IGNORE_CASE).find(reply)?.let { m ->
        val hhmm = m.groupValues[1].let { t ->
          val parts = t.split(":")
          String.format(Locale.US, "%02d:%02d", parts[0].toInt(), parts[1].toInt())
        }
        val (title, body) = persistCheckoutEntry(context, dateStr, hhmm)
        return "✓ $title — $body"
      }
      Regex("^HOURS\\|(\\d+(?:[.,]\\d+)?)", RegexOption.IGNORE_CASE).find(reply)?.let { m ->
        val h = m.groupValues[1].replace(",", ".").toDoubleOrNull() ?: 0.0
        if (h > 0.0) {
          val (title, body) = persistDirectHours(context, dateStr, h)
          return "✓ $title — $body"
        }
      }
      Regex("^STATUS\\|(S|SKD|I|A)(?:\\|(.*))?$", RegexOption.IGNORE_CASE).find(reply)?.let { m ->
        val codeStr = m.groupValues[1].uppercase(Locale.ROOT)
        val note = m.groupValues.getOrNull(2)?.trim().orEmpty()
        val label = when (codeStr) {
          "SKD" -> "SKD"
          "S" -> "Sakit"
          "I" -> "Izin"
          else -> "Alfa"
        }
        val (title, body) = persistAbsence(context, dateStr, codeStr, label, note)
        return "✓ $title — $body"
      }
      if (reply.equals("SKIP", ignoreCase = true)) {
        setSnoozedToday(context, dateStr)
        cancelFollowupAlarm(context)
        return "Oke, pengingat hari ini dilewati. Besok aktif lagi!"
      }

      return reply
    } finally {
      conn.disconnect()
    }
  }

  fun showConfirmNotification(
    context: Context,
    title: String,
    body: String,
    cancelPrompt: Boolean = true
  ) {
    ensureChannels(context)
    if (!hasNotificationPermission(context)) return

    val openIntent = Intent(context, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val contentPi = PendingIntent.getActivity(
      context,
      REQ_CONTENT_TAP,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = NotificationCompat.Builder(context, CHANNEL_CONFIRM)
      .setSmallIcon(R.drawable.ic_stat_hsri)
      .setColor(0xFF79E4C1.toInt())
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setAutoCancel(true)
      .setTimeoutAfter(12_000L)
      .setContentIntent(contentPi)

    try {
      if (cancelPrompt) {
        NotificationManagerCompat.from(context).cancel(NOTIF_ID_CHECKIN)
      }
      NotificationManagerCompat.from(context).notify(NOTIF_ID_CONFIRM, builder.build())
    } catch (_: SecurityException) {
      // Guard if revoked at runtime
    }
  }

  fun parseQuickReply(raw: String): ParsedReply {
    val lower = raw.trim().lowercase(Locale.ROOT)
    if (lower.isEmpty()) return ParsedReply.Unrecognized
    val tokens = lower
      .split(Regex("[\\s,;?!]+"))
      .map { it.trim('.') }
      .filter { it.isNotEmpty() }

    if (tokens.any { it in listOf("libur", "off", "skip", "lewati", "tidak", "gak", "ga") } &&
      !tokens.any { it in listOf("jam", "pulang", "plg") }
    ) {
      if (lower.contains("sakit") || lower.contains("skd") || lower.contains("izin") || lower.contains("ijin")) {
        // Fall through to absence parsing
      } else {
        return ParsedReply.SkipToday
      }
    }

    val absence = when {
      tokens.contains("skd") -> "SKD" to "SKD"
      tokens.contains("sakit") -> "S" to "Sakit"
      tokens.contains("izin") || tokens.contains("ijin") -> "I" to "Izin"
      tokens.any { it in listOf("alfa", "alpha", "bolos") } -> "A" to "Alfa"
      else -> null
    }
    if (absence != null) {
      val skipWords = setOf("hari", "ini", "sakit", "skd", "izin", "ijin", "alfa", "alpha", "bolos", "karena", "ya")
      val note = tokens.filterNot { it in skipWords }.joinToString(" ")
      return ParsedReply.Absence(absence.first, absence.second, note)
    }

    // "setengah 10" -> 21:30
    for (i in tokens.indices) {
      if (tokens[i] in listOf("setengah", "stgh", "stengah")) {
        val n = tokens.getOrNull(i + 1)?.toIntOrNull()
        if (n != null && n in 1..24) {
          val adj = if (n == 1) 12 else n - 1
          val h = normalizeCheckoutHour(adj, lower)
          if (h != null) return ParsedReply.Checkout(String.format(Locale.US, "%02d:30", h))
        }
      }
    }

    // "21:30" or "21.30"
    for (tok in tokens) {
      val m = Regex("^(\\d{1,2})[:.](\\d{2})$").find(tok)
      if (m != null) {
        val rawH = m.groupValues[1].toInt()
        val rawM = m.groupValues[2].toInt()
        if (rawH in 0..24 && rawM in 0..59) {
          val h = normalizeCheckoutHour(rawH, lower)
          if (h != null) return ParsedReply.Checkout(String.format(Locale.US, "%02d:%02d", h, rawM))
        }
      }
    }

    // Direct OT hours: "4j" or "4 jam"
    for (i in tokens.indices) {
      val t = tokens[i].replace(",", ".")
      if (t.endsWith("j")) {
        val v = t.dropLast(1).toDoubleOrNull()
        if (v != null && v > 0 && v <= 24) return ParsedReply.DirectHours(v)
      }
      val v = t.toDoubleOrNull()
      if (v != null && v > 0 && v <= 24 && tokens.getOrNull(i + 1) in listOf("jam", "j")) {
        return ParsedReply.DirectHours(v)
      }
    }

    // Single hour number ("9", "21", "pulang 9", "jam 8 malam")
    val numTok = tokens.firstOrNull { it.matches(Regex("^\\d{1,2}$")) }?.toIntOrNull()
    if (numTok != null && numTok in 0..24) {
      val h = normalizeCheckoutHour(numTok, lower)
      if (h != null) return ParsedReply.Checkout(String.format(Locale.US, "%02d:00", h))
    }

    return ParsedReply.Unrecognized
  }

  private fun normalizeCheckoutHour(rawH: Int, lower: String): Int? {
    val hasPagi = lower.contains("pagi")
    val hasMalam = lower.contains("malam") || lower.contains("mlm") || lower.contains("malem")
    val hasSore = lower.contains("sore")
    var h = rawH
    if (h == 24) h = 0
    else if (h == 12 && hasMalam) h = 0
    else if (h in 1..11) {
      if (hasMalam || hasSore) h += 12
      else if (!hasPagi && h in 5..11) h += 12
    }
    return if (h in 0..23) h else null
  }

  fun persistCheckoutEntry(context: Context, dateStr: String, jamPulang: String): Pair<String, String> {
    val db = readDbJson(context)
    val s = loadSettings(db)
    val (hours, pay, isHol) = calculateOt(context, dateStr, jamPulang)

    val entryObj = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else s.defaultShift)
      put("sabtu_shift", JSONObject.NULL)
      put("jam_masuk", s.jamMasuk)
      put("jam_pulang", jamPulang)
      put("ot_biasa", if (isHol) 0.0 else hours)
      put("ot_libur", if (isHol) hours else 0.0)
      put("manual_override", false)
      put("note", "")
    }
    val syncItem = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else s.defaultShift)
      put("sabtu_shift", JSONObject.NULL)
      put("jam_masuk", s.jamMasuk)
      put("jam_pulang", jamPulang)
      put("ot_hours", JSONObject.NULL)
      put("use_checkout_time", true)
      put("note", "")
    }

    patchDbAndQueue(context, dateStr, entryObj, syncItem)
    cancelFollowupAlarm(context)
    val dLabel = formatDateLabel(dateStr)
    return "Tercatat! $dLabel · Pulang $jamPulang" to "${formatHours(hours)} jam OT (+${formatRp(pay)}) · Excel siap sync"
  }

  fun persistDirectHours(context: Context, dateStr: String, hours: Double): Pair<String, String> {
    val db = readDbJson(context)
    val s = loadSettings(db)
    val (isHol, _) = isHolidayOrWeekend(context, dateStr)
    val pay = hours * (if (isHol) s.tarifLibur else s.tarifBiasa)

    val entryObj = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else s.defaultShift)
      put("sabtu_shift", JSONObject.NULL)
      put("jam_masuk", s.jamMasuk)
      put("jam_pulang", JSONObject.NULL)
      put("ot_biasa", if (isHol) 0.0 else hours)
      put("ot_libur", if (isHol) hours else 0.0)
      put("manual_override", true)
      put("note", "")
    }
    val syncItem = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else s.defaultShift)
      put("sabtu_shift", JSONObject.NULL)
      put("jam_masuk", s.jamMasuk)
      put("jam_pulang", JSONObject.NULL)
      put("ot_hours", hours)
      put("use_checkout_time", false)
      put("note", "")
    }

    patchDbAndQueue(context, dateStr, entryObj, syncItem)
    cancelFollowupAlarm(context)
    val dLabel = formatDateLabel(dateStr)
    return "Tercatat! $dLabel · ${formatHours(hours)} jam OT" to "+${formatRp(pay)} · Excel siap sync"
  }

  fun persistAbsence(context: Context, dateStr: String, code: String, label: String, note: String): Pair<String, String> {
    val (isHol, _) = isHolidayOrWeekend(context, dateStr)
    val entryObj = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else code)
      put("sabtu_shift", if (isHol) code else JSONObject.NULL)
      put("jam_masuk", JSONObject.NULL)
      put("jam_pulang", JSONObject.NULL)
      put("ot_biasa", 0.0)
      put("ot_libur", 0.0)
      put("manual_override", true)
      put("note", note)
    }
    val syncItem = JSONObject().apply {
      put("date", dateStr)
      put("shift_code", if (isHol) JSONObject.NULL else code)
      put("sabtu_shift", if (isHol) code else JSONObject.NULL)
      put("jam_masuk", JSONObject.NULL)
      put("jam_pulang", JSONObject.NULL)
      put("ot_hours", 0.0)
      put("use_checkout_time", false)
      put("note", note)
    }
    patchDbAndQueue(context, dateStr, entryObj, syncItem)
    cancelFollowupAlarm(context)
    val dLabel = formatDateLabel(dateStr)
    val extra = if (note.isNotEmpty()) " · $note" else ""
    return "Tercatat! $dLabel · $label" to "Status $code tersimpan$extra"
  }

  private fun patchDbAndQueue(context: Context, dateStr: String, entryObj: JSONObject, syncItem: JSONObject) {
    // 1. Append/replace in pending queue for Rust Mutex + realtime Excel sync on app resume
    val arr = readPendingArray(context)
    val next = JSONArray()
    for (i in 0 until arr.length()) {
      val item = arr.optJSONObject(i) ?: continue
      if (item.optString("date") != dateStr) next.put(item)
    }
    next.put(syncItem)
    writeAtomic(File(context.filesDir, PENDING_FILE), next.toString())

    // 2. Also patch absensi_hsri_db.json atomically so cold start always sees entry right away
    try {
      val dbFile = File(context.filesDir, DB_FILE)
      if (dbFile.exists()) {
        val db = JSONObject(dbFile.readText(Charsets.UTF_8))
        val entries = db.optJSONObject("entries") ?: JSONObject().also { db.put("entries", it) }
        entries.put(dateStr, entryObj)
        writeAtomic(dbFile, db.toString())
      }
    } catch (_: Exception) {
      // Pending queue will still apply cleanly when Rust resumes
    }
  }

  private fun readPendingArray(context: Context): JSONArray {
    return try {
      val f = File(context.filesDir, PENDING_FILE)
      if (!f.exists()) return JSONArray()
      JSONArray(f.readText(Charsets.UTF_8))
    } catch (_: Exception) {
      JSONArray()
    }
  }

  fun consumePendingEntriesJson(context: Context): String {
    val f = File(context.filesDir, PENDING_FILE)
    if (!f.exists()) return "[]"
    return try {
      val raw = f.readText(Charsets.UTF_8)
      f.delete()
      raw.ifBlank { "[]" }
    } catch (_: Exception) {
      "[]"
    }
  }

  private fun writeAtomic(target: File, content: String) {
    target.parentFile?.mkdirs()
    val tmp = File(target.parentFile, "${target.name}.tmp")
    tmp.writeText(content, Charsets.UTF_8)
    if (target.exists()) target.delete()
    tmp.renameTo(target)
  }
}
