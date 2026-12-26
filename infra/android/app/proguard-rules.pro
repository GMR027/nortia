# Keep MapLibre classes used through JNI and reflection.
-keep class org.maplibre.** { *; }
-dontwarn org.maplibre.**

# Las trazas de error se leen con el mapping.txt de cada versión.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# WorkManager crea los Worker por reflexión.
-keep class com.nortia.app.worker.NotificationWorker { *; }

# WorkManager instancia los workers por reflexión.
-keep class com.nortia.app.worker.** extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
