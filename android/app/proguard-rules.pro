# js/theme.js calls window.Android2048.setTheme("light" | "dark").
-keepclassmembers class io.github.mojojo4ever.game2048.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
