package id.hsri.absensi

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

class HsriAiReplyService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val dateStr = intent?.getStringExtra(HsriReminderHelper.EXTRA_DATE)
      ?: HsriReminderHelper.todayIso()
    val userText = intent?.getStringExtra(HsriReminderHelper.EXTRA_REPLY_TEXT)?.trim().orEmpty()

    if (userText.isEmpty()) {
      stopSelf(startId)
      return START_NOT_STICKY
    }

    val thinkingNotif = HsriReminderHelper.buildChatNotification(
      context = this,
      dateStr = dateStr,
      titleFallback = "HSRI OT AI",
      isFollowup = false,
      isTest = false,
      statusSubtitle = "Qwen3-4B sedang mengetik..."
    )

    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(
          HsriReminderHelper.NOTIF_ID_CHECKIN,
          thinkingNotif,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE
        )
      } else {
        startForeground(HsriReminderHelper.NOTIF_ID_CHECKIN, thinkingNotif)
      }
    } catch (_: Exception) {
      // Continue safely if foreground promotion fails on restricted ROMs
    }

    Thread {
      try {
        val aiReply = HsriReminderHelper.handleNaturalReplyViaQwen(this, dateStr, userText)
        HsriReminderHelper.appendChatMessage(this, fromUser = false, text = aiReply)
        HsriReminderHelper.postChatNotification(
          context = this,
          dateStr = dateStr,
          statusSubtitle = "Qwen3-4B · Balas lagi di sini"
        )
        MainActivity.instance?.runOnUiThread {
          MainActivity.instance?.dispatchPendingNotifSyncEvent()
        }
      } catch (e: Exception) {
        val errText = "Server Qwen3-4B belum merespons (${e.message ?: "offline"}). Balas jam singkat seperti 9, 21.30, atau sakit."
        HsriReminderHelper.appendChatMessage(this, fromUser = false, text = errText)
        HsriReminderHelper.postChatNotification(
          context = this,
          dateStr = dateStr,
          statusSubtitle = "Mode offline"
        )
      } finally {
        try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_DETACH)
          } else {
            @Suppress("DEPRECATION")
            stopForeground(false)
          }
        } catch (_: Exception) {
          // Ignore stopForeground edge errors
        }
        stopSelf(startId)
      }
    }.start()

    return START_NOT_STICKY
  }

  override fun onTimeout(startId: Int) {
    stopSelf(startId)
  }
}
