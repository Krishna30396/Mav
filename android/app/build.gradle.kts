plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raghava.mav"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.raghava.mav"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    buildTypes { release { isMinifyEnabled = false } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    // images, lightmaps and binary buffers are already compressed (or need random access)
    androidResources { noCompress += listOf("webp", "jpg", "png", "bin", "glb", "ttf") }
}

// The app is the same web build as the preview: copy it in before every build, so the
// APK always carries the current preview, brochure images, fonts and the baked 3D flat.
val mav = rootProject.file("..")
val syncMav by tasks.registering(Sync::class) {
    into(layout.projectDirectory.dir("src/main/assets/mav"))
    from(mav.resolve("preview")) {
        into("preview")
        include("app.html", "mav-loader.js", "assets/**")
    }
    from(mav.resolve("MAV/Sources/MAV/Resources")) { into("MAV/Sources/MAV/Resources") }
    from(mav.resolve("console/assets/certificates")) { into("console/assets/certificates") }
}
tasks.named("preBuild") { dependsOn(syncMav) }

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.12.1")
}
