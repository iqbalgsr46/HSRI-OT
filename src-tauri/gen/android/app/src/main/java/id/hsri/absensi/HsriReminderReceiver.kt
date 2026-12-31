package id.hsri.absensi

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.RemoteInput

class HsriReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    val dateStr = intent.getStringExtra(HsriReminderHelper.EXTRA_DATE) ?: HsriReminderHelper.todayIso()

    when (action) {
      HsriReminderHelper.ACTION_DAILY_PING -> {
        HsriReminderHelper.scheduleDailyAlarm(context)
        if (!HsriReminderHelper.isEnabled(context)) return
        if (HsriReminderHelper.isDateLogged(context, dateStr)) return
        if (HsriReminderHelper.isSnoozedToday(context, dateStr)) return
        HsriReminderHelper.showCheckinNotification(context, dateStr, isFollowup = false)
        HsriReminderHelper.scheduleFollowupAlarm(context, dateStr)
      }

      HsriReminderHelper.ACTION_FOLLOWUP_PING -> {
        if (!HsriReminderHelper.isEnabled(context)) return
        if (HsriReminderHelper.isDateLogged(context, dateStr)) return
        if (HsriReminderHelper.isSnoozedToday(context, dateStr)) return
        HsriReminderHelper.showCheckinNotification(context, dateStr, isFollowup = true)
      }

      HsriReminderHelper.ACTION_TEST_PING -> {
        HsriReminderHelper.showCheckinNotification(context, dateStr, isFollowup = false, isTest = true)
      }

      HsriReminderHelper.ACTION_QUICK_SAVE -> {
        val jamPulang = intent.getStringExtra(HsriReminderHelper.EXTRA_TIME) ?: return
        val (title, body) = HsriReminderHelper.persistCheckoutEntry(context, dateStr, jamPulang)
        HsriReminderHelper.showConfirmNotification(context, title, body)
        notifyUiIfAlive(context)
      }

      HsriReminderHelper.ACTION_SKIP_TODAY -> {
        HsriReminderHelper.setSnoozedToday(context, dateStr)
        HsriReminderHelper.cancelFollowupAlarm(context)
        HsriReminderHelper.showConfirmNotification(
          context,
          "Pengingat hari ini dilewati",
          "Istirahat yang cukup! Pengingat aktif kembali besok."
        )
      }

      HsriReminderHelper.ACTION_REPLY -> {
        val results = RemoteInput.getResultsFromIntent(intent)
        val replyText = results?.getCharSequence(HsriReminderHelper.KEY_REMOTE_REPLY)?.toString()?.trim() ?: ""
        if (replyText.isNotEmpty()) {
          HsriReminderHelper.appendChatMessage(context, fromUser = true, text = replyText)
        }
        when (val parsed = HsriReminderHelper.parseQuickReply(replyText)) {
          is HsriReminderHelper.ParsedReply.Checkout -> {
            val (title, body) = HsriReminderHelper.persistCheckoutEntry(context, dateStr, parsed.timeHHMM)
            HsriReminderHelper.appendChatMessage(context, fromUser = false, text = "✓ $title — $body")
            HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Tersimpan · Balas lagi di sini")
            notifyUiIfAlive(context)
          }
          is HsriReminderHelper.ParsedReply.DirectHours -> {
            val (title, body) = HsriReminderHelper.persistDirectHours(context, dateStr, parsed.hours)
            HsriReminderHelper.appendChatMessage(context, fromUser = false, text = "✓ $title — $body")
            HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Tersimpan · Balas lagi di sini")
            notifyUiIfAlive(context)
          }
          is HsriReminderHelper.ParsedReply.Absence -> {
            val (title, body) = HsriReminderHelper.persistAbsence(
              context, dateStr, parsed.code, parsed.label, parsed.note
            )
            HsriReminderHelper.appendChatMessage(context, fromUser = false, text = "✓ $title — $body")
            HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Tersimpan · Balas lagi di sini")
            notifyUiIfAlive(context)
          }
          is HsriReminderHelper.ParsedReply.SkipToday -> {
            HsriReminderHelper.setSnoozedToday(context, dateStr)
            HsriReminderHelper.cancelFollowupAlarm(context)
            HsriReminderHelper.appendChatMessage(context, fromUser = false, text = "Oke, pengingat hari ini dilewati. Besok aktif lagi!")
            HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Hari ini libur")
          }
          is HsriReminderHelper.ParsedReply.Unrecognized -> {
            if (replyText.isNotEmpty() && HsriReminderHelper.isRemoteAiReady(context)) {
              val svcIntent = Intent(context, HsriAiReplyService::class.java).apply {
                putExtra(HsriReminderHelper.EXTRA_DATE, dateStr)
                putExtra(HsriReminderHelper.EXTRA_REPLY_TEXT, replyText)
              }
              try {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                  context.startForegroundService(svcIntent)
                } else {
                  context.startService(svcIntent)
                }
              } catch (_: Exception) {
                HsriReminderHelper.appendChatMessage(
                  context,
                  fromUser = false,
                  text = "Belum bisa memanggil Qwen3-4B di latar belakang. Coba ketik 9, 21.30, atau sakit."
                )
                HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Mode offline")
              }
            } else {
              HsriReminderHelper.appendChatMessage(
                context,
                fromUser = false,
                text = "Coba ketik singkat (9, 21.30, setengah 10, sakit, izin) — atau aktifkan Server AI Rumah Qwen3-4B di Setelan untuk obrolan bebas!"
              )
              HsriReminderHelper.postChatNotification(context, dateStr, statusSubtitle = "Mode offline")
            }
          }
        }
      }
    }
  }

  private fun notifyUiIfAlive(context: Context) {
    MainActivity.instance?.runOnUiThread {
      MainActivity.instance?.dispatchPendingNotifSyncEvent()
    }
  }
}

class HsriBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED ||
      action == Intent.ACTION_TIME_CHANGED ||
      action == Intent.ACTION_TIMEZONE_CHANGED
    ) {
      if (HsriReminderHelper.isEnabled(context)) {
        HsriReminderHelper.scheduleDailyAlarm(context)
      }
    }
  }
}
