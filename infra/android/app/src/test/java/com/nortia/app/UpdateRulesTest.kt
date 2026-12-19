package com.nortia.app

import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.AppVersionInfo
import com.nortia.app.data.UpdateRules
import com.nortia.app.data.VersionSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateRulesTest {
    private val sha = "a".repeat(64)

    private fun version(
        name: String = "0.3.0",
        code: Int? = 3,
        path: String? = "android/nortia-android-0.3.0-3.apk",
        hash: String? = sha,
        size: Long? = 52_000_000L,
        stable: Boolean = true,
    ) = AppVersionInfo(
        id = "id-$name-$code",
        version = name,
        notesEs = "Notas",
        notesEn = "Notes",
        changelogMd = "## ES",
        changelogMdEn = "## EN",
        releasedAt = "2026-12-18T10:00:00Z",
        androidVersionCode = code,
        androidApkPath = path,
        androidApkSha256 = hash,
        androidApkSizeBytes = size,
    )

    @Test
    fun selectsHighestNewerAndroidRelease() {
        val versions = listOf(
            version(name = "0.2.0", code = 2),
            version(name = "0.4.0", code = 4),
            version(name = "0.3.0", code = 3),
            version(name = "0.5.0", code = 5, path = null),
        )
        val update = UpdateRules.selectUpdate(2, versions, VersionSettings("0.4.0", "0.2.0", 2))
        assertNotNull(update)
        assertEquals("0.4.0", update!!.version)
        assertEquals(4, update.versionCode)
        assertFalse(update.required)
    }

    @Test
    fun requiredWhenBelowPublishedThresholdAndCandidateSatisfiesIt() {
        val update = UpdateRules.selectUpdate(
            2,
            listOf(version()),
            VersionSettings("0.3.0", "0.2.0", 3),
        )
        assertNotNull(update)
        assertTrue(update!!.required)
        assertTrue(update.localizedNotes("en") == "Notes")
        assertEquals("## EN", update.localizedChangelog("en"))
    }

    @Test
    fun neverForcesAnImpossibleOrOlderCandidate() {
        val older = UpdateRules.selectUpdate(
            2,
            listOf(version(name = "0.2.1", code = 2)),
            VersionSettings("0.3.0", "0.2.0", 3),
        )
        // code 2 no es mayor al instalado: no hay actualización.
        assertNull(older)

        val lowerThanThreshold = UpdateRules.selectUpdate(
            1,
            listOf(version(name = "0.2.0", code = 2)),
            VersionSettings("0.3.0", "0.1.0", 3),
        )
        assertNotNull(lowerThanThreshold)
        assertFalse(lowerThanThreshold!!.required)
    }

    @Test
    fun rejectsInvalidApkMetadata() {
        val invalidHash = version(hash = "xyz")
        val invalidSize = version(size = 0)
        val invalidPath = version(path = " ")
        assertNull(UpdateRules.selectUpdate(2, listOf(invalidHash, invalidSize, invalidPath), null))
        assertNull(UpdateRules.selectUpdate(3, listOf(version()), null))
    }

    @Test
    fun urlAndJsonRoundTrip() {
        val update = UpdateRules.selectUpdate(2, listOf(version(path = "android/Nortia 0.3.apk")), null)!!
        val url = UpdateRules.apkPublicUrl("https://example.test/sb/", "android/Nortia 0.3.apk")
        assertEquals("https://example.test/sb/storage/v1/object/public/app-releases/android/Nortia%200.3.apk", url)
        val parsed = AppUpdateInfo.fromJson(update.toJson())
        assertNotNull(parsed)
        assertEquals(update.versionCode, parsed!!.versionCode)
        assertEquals(update.sha256, parsed.sha256)
        assertEquals(update.apkPath, parsed.apkPath)
        assertEquals(update.sizeBytes, parsed.sizeBytes)
    }
}
