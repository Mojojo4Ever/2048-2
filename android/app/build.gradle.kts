import java.util.Properties
import javax.inject.Inject

plugins {
    id("com.android.application")
}

// Release signing key, kept out of version control (keystore.properties is git-ignored).
// Every update must be signed with this same key, so back up the keystore.
val signingProps = Properties().apply {
    rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use(::load)
}

android {
    namespace = "io.github.mojojo4ever.game2048"
    compileSdk = 37
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "io.github.mojojo4ever.game2048"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        if (signingProps.isNotEmpty()) {
            create("release") {
                storeFile = file(signingProps.getProperty("storeFile"))
                storePassword = signingProps.getProperty("storePassword")
                keyAlias = signingProps.getProperty("keyAlias")
                keyPassword = signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            // Installs beside the release app instead of clashing with it.
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    packaging {
        resources.excludes += setOf("META-INF/*.version", "kotlin/**", "DebugProbesKt.bin")
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

/**
 * Copies the game (index.html, js/, style/, favicon) from the repo root into the APK's
 * assets as web/. The web files stay the only source; the app adds no game code.
 * The service worker and manifest are left out: the app is offline by itself.
 */
abstract class SyncWebAssets : DefaultTask() {
    @get:InputFiles
    abstract val webFiles: ConfigurableFileCollection

    @get:Internal
    abstract val webRoot: DirectoryProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun run() {
        fs.sync {
            from(webRoot) { include(WEB_FILES) }
            into(outputDir.dir("web"))
        }
    }

    companion object {
        val WEB_FILES = listOf("index.html", "favicon.ico", "js/*.js", "style/*.css", "style/fonts/**")
    }
}

val repoRoot = rootProject.layout.projectDirectory.dir("..")
val syncWebAssets = tasks.register<SyncWebAssets>("syncWebAssets") {
    webRoot.set(repoRoot)
    webFiles.from(repoRoot.asFileTree.matching { include(SyncWebAssets.WEB_FILES) })
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(syncWebAssets, SyncWebAssets::outputDir)
    }
}
