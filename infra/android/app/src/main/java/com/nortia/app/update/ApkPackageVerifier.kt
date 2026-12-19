package com.nortia.app.update

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import com.nortia.app.data.AppUpdateInfo
import java.io.File
import java.security.MessageDigest

/**
 * Verifica que el APK descargado sea realmente Nortia, con el versionCode
 * esperado y firmado con el mismo certificado que la app instalada.
 */
object ApkPackageVerifier {
    fun verify(context: Context, file: File, expected: AppUpdateInfo): String? {
        if (!file.exists() || file.length() != expected.sizeBytes) {
            return "El archivo descargado tiene un tamaño inesperado."
        }
        val pm = context.packageManager
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            @Suppress("DEPRECATION")
            PackageManager.GET_SIGNATURES
        }
        @Suppress("DEPRECATION")
        val archive = pm.getPackageArchiveInfo(file.absolutePath, flags)
            ?: return "El archivo descargado no es un APK válido."
        if (archive.packageName != context.packageName) {
            return "El paquete descargado no corresponde a Nortia."
        }
        val archiveCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archive.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            archive.versionCode.toLong()
        }
        if (archiveCode != expected.versionCode.toLong()) {
            return "La versión del APK no coincide con la publicada."
        }
        if (!archive.versionName.isNullOrBlank() && archive.versionName != expected.version) {
            return "La versión del APK no coincide con la publicada."
        }
        val archiveCerts = certificateDigests(archive)
        if (archiveCerts.isEmpty()) {
            return "No pudimos leer la firma del APK descargado."
        }
        @Suppress("DEPRECATION")
        val installed = try {
            pm.getPackageInfo(context.packageName, flags)
        } catch (_: Exception) {
            return "No pudimos leer la firma de la app instalada."
        }
        val installedCerts = certificateDigests(installed)
        if (installedCerts.isEmpty()) {
            return "No pudimos leer la firma de la app instalada."
        }
        if (archiveCerts.intersect(installedCerts).isEmpty()) {
            return "La firma del APK no coincide con la app instalada."
        }
        return null
    }

    private fun certificateDigests(info: PackageInfo): Set<String> {
        val digests = HashSet<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signing = info.signingInfo
            if (signing != null) {
                val signers = if (signing.hasMultipleSigners()) {
                    signing.apkContentsSigners
                } else {
                    signing.signingCertificateHistory ?: signing.apkContentsSigners
                }
                signers?.forEach { signature ->
                    digests.add(sha256(signature.toByteArray()))
                }
                signing.apkContentsSigners?.forEach { signature ->
                    digests.add(sha256(signature.toByteArray()))
                }
            }
        } else {
            @Suppress("DEPRECATION")
            info.signatures?.forEach { signature ->
                digests.add(sha256(signature.toByteArray()))
            }
        }
        return digests
    }

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
