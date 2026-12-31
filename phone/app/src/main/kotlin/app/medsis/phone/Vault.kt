package app.medsis.phone

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Everything on this phone is locked with AES-256-GCM. `about` ties a file to its purpose, so one can't be passed off as another. */
class Vault(private val dir: File, private val key: SecretKey) {
    init { dir.mkdirs() }
    fun names(): List<String> = dir.list().orEmpty().map { it.removeSuffix(".old").removeSuffix(".new") }.distinct().sorted()
    /** Either the old file or the whole new one is there, even if the battery goes. */
    fun write(name: String, data: ByteArray) {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key); updateAAD(name.toByteArray()) }
        val file = File(dir, name)
        val fresh = File(dir, "$name.new")
        fresh.outputStream().use { it.write(c.iv); it.write(c.doFinal(data)); it.fd.sync() }
        if (file.exists() && !file.renameTo(File(dir, "$name.old"))) throw IOException("The phone could not save this")
        if (!fresh.renameTo(file)) throw IOException("The phone could not save this")
    }
    /** null: there is none. A damaged file falls back to the new one that was being put in place, then to the one before. */
    fun read(name: String): ByteArray? {
        val there = listOf(name, "$name.new", "$name.old").map { File(dir, it) }.filter { it.exists() }
        for (f in there) try {
            val b = f.readBytes()
            return Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, b, 0, 12)); updateAAD(name.toByteArray()); doFinal(b, 12, b.size - 12) }
        } catch (_: GeneralSecurityException) {} catch (_: IllegalArgumentException) {}
        if (there.isNotEmpty()) throw IOException("The saved records on this phone are damaged and could not be opened")
        return null
    }
    fun delete(name: String) { for (x in listOf("", ".new", ".old")) File(dir, name + x).delete() }
    /** A file that can't be opened is kept, but no longer looked at. */
    fun setAside(name: String) { for (x in listOf("", ".new", ".old")) File(dir, name + x).let { if (it.exists()) it.renameTo(File(dir, "bad-$name$x")) } }

    companion object {
        fun newName() = UUID.randomUUID().toString()
        /** A key made inside the phone's own keystore. It can be used there but never read out. */
        fun phoneKey(): SecretKey {
            val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (store.getKey("medsis", null) as? SecretKey)?.let { return it }
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
                init(KeyGenParameterSpec.Builder("medsis", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
                generateKey()
            }
        }
    }
}
