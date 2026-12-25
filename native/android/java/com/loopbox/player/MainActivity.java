package com.loopbox.player;

import android.os.Bundle;
import android.content.Intent;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HamzaMusicPlugin.class);
        registerPlugin(HamzaConvertPlugin.class);
        registerPlugin(ListenerThemePlugin.class);
        super.onCreate(savedInstanceState);
        android.webkit.WebView.setWebContentsDebuggingEnabled(false);
        if(getBridge()!=null&&getBridge().getWebView()!=null){
            android.webkit.WebSettings settings=getBridge().getWebView().getSettings();
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(true); // Android system picker content URIs only; file URLs stay disabled.
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { handlePlayerBack(); }
        });
    }
    @Override public void onResume(){
        super.onResume();
        MusicSessionService.taskClosed=false;
    }
    @Override public void onDestroy(){
        if(isFinishing())MusicSessionService.closeTask(this);
        super.onDestroy();
    }
    @Override protected void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
    }
    @Override public void onBackPressed() { handlePlayerBack(); }
    private void handlePlayerBack() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            moveTaskToBack(true);
            return;
        }
        getBridge().getWebView().evaluateJavascript(
            "window.hamzaBack ? window.hamzaBack() : false",
            result -> { if (!"true".equals(result)) moveTaskToBack(true); });
    }
}
