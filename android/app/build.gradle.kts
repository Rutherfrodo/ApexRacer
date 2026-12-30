import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Stałe źródło wersji z pliku ../version.properties (generowane z /version.json)
val versionProps = Properties().apply {
    val file = rootProject.file("version.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

// Opcjonalny plik podpisu dla wydań release (zapewnia bezkonfliktowe aktualizacje)
val keystoreProps = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "com.apexracing.game"
    compileSdk = 35

    defaultConfig {
        // NIGDY nie zmieniaj applicationId przy aktualizacjach!
        applicationId = versionProps.getProperty("APP_ID", "com.apexracing.game")
        minSdk = 24
        targetSdk = 35
        // Zawsze zwiększaj VERSION_CODE o +1 dla każdej nowej wersji w /version.json
        versionCode = versionProps.getProperty("VERSION_CODE", "16").toInt()
        versionName = versionProps.getProperty("VERSION_NAME", "1.16.0")
    }

    signingConfigs {
        if (keystoreProps.containsKey("storeFile")) {
            create("release") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (signingConfigs.findByName("release") != null) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            // Brak sufiksu applicationIdSuffix — aktualizacje debug zawsze nadpisują tę samą instalację
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
}
