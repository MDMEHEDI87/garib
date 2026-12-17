package com.example

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color as AndroidColor
import android.os.Bundle
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.ui.theme.CosmosVoid
import com.example.ui.theme.MyApplicationTheme
import java.io.ByteArrayInputStream

private const val VIRTUAL_ORIGIN = "https://appassets.androidplatform.net"

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
    )

    setContent {
      MyApplicationTheme {
        CosmicBloomHost()
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun CosmicBloomHost() {
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  val density = LocalDensity.current
  val safeInsets = WindowInsets.safeDrawing

  val topInsetDp = with(density) { safeInsets.getTop(density).toDp().value }
  val bottomInsetDp = with(density) { safeInsets.getBottom(density).toDp().value }

  val webView = remember {
    WebView(context).apply {
      setBackgroundColor(AndroidColor.parseColor("#03050A"))
      setLayerType(View.LAYER_TYPE_HARDWARE, null)
      overScrollMode = View.OVER_SCROLL_NEVER
      isVerticalScrollBarEnabled = false
      isHorizontalScrollBarEnabled = false

      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        allowFileAccess = false
        allowContentAccess = false
        cacheMode = WebSettings.LOAD_NO_CACHE
        useWideViewPort = true
        loadWithOverviewMode = true
      }
    }
  }

  DisposableEffect(webView, topInsetDp, bottomInsetDp) {
    webView.webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?,
      ): WebResourceResponse? {
        val url = request?.url ?: return null
        if (url.host != "appassets.androidplatform.net") return null

        val rawPath = url.path?.trimStart('/') ?: "index.html"
        val cleanPath = if (rawPath.isEmpty()) "index.html" else rawPath
        if (cleanPath.contains("..")) return notFoundResponse()

        return serveAsset(context, cleanPath)
      }

      override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        view?.evaluateJavascript(
          "window.applySafeInsets && window.applySafeInsets(${topInsetDp}, ${bottomInsetDp})",
          null,
        )
      }
    }

    if (webView.url == null) {
      webView.loadUrl("$VIRTUAL_ORIGIN/index.html")
    }

    val observer = LifecycleEventObserver { _, event ->
      when (event) {
        Lifecycle.Event.ON_PAUSE -> {
          webView.onPause()
          webView.evaluateJavascript(
            "window.setCosmicPaused && window.setCosmicPaused(true)",
            null,
          )
        }
        Lifecycle.Event.ON_RESUME -> {
          webView.onResume()
          webView.evaluateJavascript(
            "window.setCosmicPaused && window.setCosmicPaused(false)",
            null,
          )
        }
        else -> Unit
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)

    onDispose {
      lifecycleOwner.lifecycle.removeObserver(observer)
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(CosmosVoid),
  ) {
    AndroidView(
      factory = { webView },
      modifier = Modifier
        .fillMaxSize()
        .testTag("cosmos_webview"),
    )
  }
}

private fun serveAsset(context: Context, cleanPath: String): WebResourceResponse {
  val mimeType = when {
    cleanPath.endsWith(".html") -> "text/html"
    cleanPath.endsWith(".css") -> "text/css"
    cleanPath.endsWith(".js") -> "application/javascript"
    cleanPath.endsWith(".jpg") || cleanPath.endsWith(".jpeg") -> "image/jpeg"
    cleanPath.endsWith(".png") -> "image/png"
    cleanPath.endsWith(".svg") -> "image/svg+xml"
    else -> "application/octet-stream"
  }

  return try {
    val stream = context.assets.open("cosmic_bloom/$cleanPath")
    WebResourceResponse(mimeType, "UTF-8", stream)
  } catch (_: Exception) {
    notFoundResponse()
  }
}

private fun notFoundResponse(): WebResourceResponse =
  WebResourceResponse(
    "text/plain",
    "UTF-8",
    404,
    "Not Found",
    emptyMap(),
    ByteArrayInputStream(ByteArray(0)),
  )
