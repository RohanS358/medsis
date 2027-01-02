plugins { id("com.android.application"); kotlin("plugin.serialization"); kotlin("plugin.compose") }
android {
    namespace = "app.medsis.phone"
    compileSdk { version = release(37) { minorApiLevel = 2 } }
    defaultConfig { applicationId = "app.medsis.phone"; minSdk = 28; targetSdk = 37
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") } // real phones. The reading engine is large, once for each kind of processor
        // One version for both apps, from the laptop's package.json: 1.2.3 is number 10203.
        versionName = Regex("\"version\"\\s*:\\s*\"([^\"]*)\"").find(rootDir.resolve("../package.json").readText())!!.groupValues[1]
        versionCode = versionName!!.split(".").fold(0) { all, n -> all * 100 + n.toInt() }
        // The same server as the laptop: resources/online.json.
        buildConfigField("String", "SERVER", "\"${Regex("\"server\"\\s*:\\s*\"([^\"]*)\"").find(rootDir.resolve("../resources/online.json").readText())?.groupValues?.get(1) ?: ""}\"")
    }
    // Only a release has the key. It comes from outside, never from this folder.
    System.getenv("MEDSIS_KEYSTORE")?.let { file ->
        signingConfigs.create("release") { storeFile = File(file); storePassword = System.getenv("MEDSIS_KEYSTORE_PASSWORD"); keyAlias = System.getenv("MEDSIS_KEY_ALIAS") ?: "medsis"; keyPassword = storePassword }
        buildTypes.getByName("release") { signingConfig = signingConfigs.getByName("release") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    buildFeatures { compose = true; buildConfig = true }
    packaging { jniLibs.excludes += "lib/x86/**"; jniLibs.useLegacyPackaging = true } // the reading engine packed small: less than half to download
    packaging { resources.excludes += listOf("META-INF/versions/9/OSGI-INF/MANIFEST.MF", "META-INF/LICENSE*", "META-INF/NOTICE*") }
    // The Nepali font, named in font.json there. The laptop uses the same files.
    sourceSets["main"].assets.directories += "../../resources/nepali"
    // The AI that reads photos: npm run eye.
    sourceSets["main"].assets.directories += "../../resources/eye"
    // Medsis's own voice, the same files as on the laptop.
    sourceSets["main"].assets.directories += "../../resources/voice"
    androidResources { noCompress += "onnx" }
    // The tests read the laptop's results and the invented papers of other clinics.
    sourceSets["test"].resources.directories += listOf("../rules/src/test/resources", "../../tests/papers")
    testOptions { unitTests { isIncludeAndroidResources = true; all { it.maxHeapSize = "2g"; it.maxParallelForks = 2; it.systemProperty("robolectric.graphicsMode", "NATIVE"); it.systemProperty("shots", rootDir.resolve("build/shots").path) } } }
}
// Without the models the app would build and then not read a single photo.
tasks.named("preBuild") { doFirst { require(rootDir.resolve("../resources/eye/nepali.yml").exists()) { "The AI that reads photos is missing. In the project folder, while online: npm run eye" }; require(file("libs/voice-engine.aar").exists()) { "The engine of the voice is missing. In the project folder, while online: npm run eye" } } }
configurations.matching { it.name.endsWith("UnitTestRuntimeClasspath") }.configureEach { exclude("com.microsoft.onnxruntime", "onnxruntime-android") }
dependencies {
    implementation(project(":rules"))
    implementation(platform("androidx.compose:compose-bom:2026.12.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.13.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("com.tom-roush:pdfbox-android:2.0.27.0")
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.32.0")
    // QR codes of invitations: ZXing makes and reads them, CameraX shows what the camera sees.
    implementation("com.google.zxing:core:3.5.4")
    for (part in listOf("camera2", "lifecycle", "view")) implementation("androidx.camera:camera-$part:1.7.0")
    // The same engine for this computer, so that the tests read real photos.
    testImplementation("com.microsoft.onnxruntime:onnxruntime:1.32.0")
    // The voice: sherpa-onnx with its own ONNX Runtime inside, so it does not meet the one that reads photos.
    implementation(files("libs/voice-engine.aar"))
    // The AI that talks (Brain.kt). The model itself is fetched once, when the person agrees.
    implementation("com.google.ai.edge.litertlm:litertlm-android:0.21.0")
    testImplementation(kotlin("test-junit"))
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("androidx.test:core:1.7.0")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
