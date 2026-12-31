package id.hsri.absensi

import android.Manifest
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

class MainActivity : TauriActivity() {
  companion object {
    @Volatile
    var instance: MainActivity? = null
  }

  private var activeWebView: WebView? = null
  private var sendTestAfterPermission = false

  private val notifPermLauncher = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted ->
    if (granted && sendTestAfterPermission) {
      sendTestAfterPermission = false
      HsriReminderHelper.showCheckinNotification(
        this,
        HsriReminderHelper.todayIso(),
        isFollowup = false,
        isTest = true
      )
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    instance = this
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    HsriReminderHelper.ensureChannels(this)
    if (HsriReminderHelper.isEnabled(this)) {
      HsriReminderHelper.scheduleDailyAlarm(this)
    }
  }

  override fun onResume() {
    super.onResume()
    instance = this
    dispatchPendingNotifSyncEvent()
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    activeWebView = webView
    webView.addJavascriptInterface(HsriExcelBridge(), "HsriAndroid")
  }

  fun dispatchPendingNotifSyncEvent() {
    val wv = activeWebView ?: return
    wv.post {
      wv.evaluateJavascript("window.dispatchEvent(new Event('hsri-notif-sync'));", null)
    }
  }

  inner class HsriExcelBridge {
    private val mimeXlsx =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    @JavascriptInterface
    fun saveExcelToDownloads(fileName: String, base64Data: String): String {
      return try {
        val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val resolver = applicationContext.contentResolver
          // Remove existing file with same name in Download/Absensi_PT_HSRI so it stays realtime
          val sel = "${MediaStore.Downloads.DISPLAY_NAME} = ? AND ${MediaStore.Downloads.RELATIVE_PATH} = ?"
          val relPath = "${Environment.DIRECTORY_DOWNLOADS}/Absensi_PT_HSRI/"
          resolver.delete(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            sel,
            arrayOf(safeName, relPath)
          )

          val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, safeName)
            put(MediaStore.Downloads.MIME_TYPE, mimeXlsx)
            put(MediaStore.Downloads.RELATIVE_PATH, relPath)
            put(MediaStore.Downloads.IS_PENDING, 1)
          }
          val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: return "ERROR:Tidak bisa membuat file di Downloads"
          resolver.openOutputStream(uri)?.use { it.write(bytes) }
          values.clear()
          values.put(MediaStore.Downloads.IS_PENDING, 0)
          resolver.update(uri, values, null, null)
          "OK:Download/Absensi_PT_HSRI/$safeName"
        } else {
          @Suppress("DEPRECATION")
          val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "Absensi_PT_HSRI"
          )
          if (!dir.exists()) dir.mkdirs()
          val out = File(dir, safeName)
          FileOutputStream(out).use { it.write(bytes) }
          "OK:${out.absolutePath}"
        }
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Gagal menyimpan Excel"}"
      }
    }

    @JavascriptInterface
    fun shareExcel(fileName: String, base64Data: String): String {
      return try {
        val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val bytes = Base64.decode(base64Data, Base64.DEFAULT)
        val outDir = File(cacheDir, "exports")
        if (!outDir.exists()) outDir.mkdirs()
        val outFile = File(outDir, safeName)
        FileOutputStream(outFile).use { it.write(bytes) }

        val uri = FileProvider.getUriForFile(
          this@MainActivity,
          "${applicationContext.packageName}.fileprovider",
          outFile
        )
        runOnUiThread {
          val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeXlsx
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, safeName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          startActivity(Intent.createChooser(intent, "Bagikan File Excel"))
        }
        "OK:$safeName"
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Gagal membagikan Excel"}"
      }
    }

    @JavascriptInterface
    fun configureSmartReminder(
      enabled: Boolean,
      hour: Int,
      minute: Int,
      followupEnabled: Boolean,
      followupMinutes: Int
    ): String {
      return try {
        HsriReminderHelper.saveConfig(
          this@MainActivity, enabled, hour, minute, followupEnabled, followupMinutes
        )
        if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          !HsriReminderHelper.hasNotificationPermission(this@MainActivity)
        ) {
          runOnUiThread {
            sendTestAfterPermission = false
            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
          }
        }
        "OK"
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Gagal mengatur pengingat"}"
      }
    }

    @JavascriptInterface
    fun sendTestSmartNotification(): String {
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          !HsriReminderHelper.hasNotificationPermission(this@MainActivity)
        ) {
          runOnUiThread {
            sendTestAfterPermission = true
            notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
          }
          return "PERMISSION_REQUESTED"
        }
        HsriReminderHelper.showCheckinNotification(
          this@MainActivity,
          HsriReminderHelper.todayIso(),
          isFollowup = false,
          isTest = true
        )
        "OK"
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Gagal mengirim tes notifikasi"}"
      }
    }

    @JavascriptInterface
    fun notifyTodayLogged(dateStr: String): String {
      return try {
        if (dateStr == HsriReminderHelper.todayIso()) {
          HsriReminderHelper.cancelFollowupAlarm(this@MainActivity)
          HsriReminderHelper.cancelCheckinNotification(this@MainActivity)
        }
        "OK"
      } catch (_: Exception) {
        "OK"
      }
    }

    @JavascriptInterface
    fun consumePendingNotifEntries(): String {
      return HsriReminderHelper.consumePendingEntriesJson(this@MainActivity)
    }

    @JavascriptInterface
    fun configureRemoteAi(
      enabled: Boolean,
      endpoint: String,
      apiKey: String,
      model: String
    ): String {
      return try {
        HsriReminderHelper.saveRemoteAiConfig(
          this@MainActivity, enabled, endpoint, apiKey, model
        )
        "OK"
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Gagal menyimpan konfigurasi AI"}"
      }
    }

    @JavascriptInterface
    fun openBatterySettings(): String {
      return try {
        runOnUiThread {
          val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", packageName, null)
          }
          startActivity(intent)
        }
        "OK"
      } catch (e: Exception) {
        "ERROR:${e.message ?: "Tidak bisa membuka pengaturan aplikasi"}"
      }
    }
  }
}
