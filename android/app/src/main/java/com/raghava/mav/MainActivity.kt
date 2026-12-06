package com.raghava.mav

import android.annotation.SuppressLint
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

/**
 * The IRIS resident app on Android: the same web build as the MAV preview (brochure imagery,
 * fonts, the six SOW moments and the baked 3D flat), bundled in the APK and served offline
 * from https://appassets.androidplatform.net/mav/..., drawn edge to edge under the system bars.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var barsJs = ""

    private val pickImage = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri != null) arrayOf(uri) else null)
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        window.isNavigationBarContrastEnforced = false

        // debug builds only: lets chrome://inspect / CDP attach for profiling (release APKs stay closed)
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)

        loader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = newWeb()
        setContentView(web)
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) web.loadUrl(START)

        // Back closes the 3D view, then an open sheet, then steps back a screen; on Home it leaves the app.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript(BACK_JS) { handled ->
                    if (handled != "1") { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
                }
            }
        })
    }

    private lateinit var loader: WebViewAssetLoader

    @SuppressLint("SetJavaScriptEnabled")
    private fun newWeb(): WebView = WebView(this).apply {
        setBackgroundColor(Color.parseColor("#131910"))
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = true
        }
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) { view.evaluateJavascript(barsJs, null) }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)?.also { r ->
                    // ES modules must be served as JavaScript
                    val p = request.url.path.orEmpty()
                    if (p.endsWith(".js") || p.endsWith(".mjs")) r.mimeType = "text/javascript"
                    else if (p.endsWith(".gltf")) r.mimeType = "model/gltf+json"
                }

            // The page's renderer process was killed (Android reclaims it under memory pressure) or crashed. Unhandled, that
            // takes the whole app down; instead put a fresh WebView in its place and reopen the app (sign-in is remembered).
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (view !== web) return true
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                web = newWeb()
                setContentView(web)
                web.loadUrl(START)
                return true
            }
        }
        webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                pickImage.launch("image/*")
                return true
            }
        }
        // Hand the system bar sizes to the page (as CSS px) so the tab bar sits clear of the nav/gesture bar.
        ViewCompat.setOnApplyWindowInsetsListener(this) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val d = resources.displayMetrics.density
            barsJs = "document.documentElement.style.setProperty('--sat','${b.top / d}px');" +
                "document.documentElement.style.setProperty('--sab','${b.bottom / d}px');"
            (v as WebView).evaluateJavascript(barsJs, null)
            insets
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onPause() { super.onPause(); web.onPause() }
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onDestroy() { web.destroy(); super.onDestroy() }

    private companion object {
        const val START = "https://appassets.androidplatform.net/mav/preview/app.html?device"
        const val BACK_JS = """(function(){try{
            var v=document.getElementById('rHero'); if(v&&v.classList.contains('full')){collapse3D();return 1;}
            var s=document.getElementById('sheetWrap'); if(s&&s.classList.contains('on')){closeSheet();return 1;}
            var p=document.getElementById('pres'); if(p&&p.classList.contains('on')){togglePres();return 1;}
            if(stack.length){backTo();return 1;}
            if(current!=='home'){tab('home');return 1;}
        }catch(e){} return 0;})()"""
    }
}
