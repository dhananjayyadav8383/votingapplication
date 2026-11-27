package com.facevote.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class EncryptedTemplatePayload(
    val encryptedEmbeddingBase64: String,
    val ivBase64: String,
    val keyWrapId: String,
    val templateHashSha256: String
)

class TemplateCryptoManager(
    private val keyAlias: String = "facevote_biometric_aes_key_v1"
) {
    private val keyStoreType = "AndroidKeyStore"

    fun encryptEmbedding(embedding: FloatArray): EncryptedTemplatePayload {
        val plainBytes = floatArrayToBytes(embedding)
        val secretKey = getOrCreateAesKey()

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val ciphertext = cipher.doFinal(plainBytes)
        val iv = cipher.iv

        // Scrub plaintext vector bytes from memory immediately after encryption
        plainBytes.fill(0)

        val encryptedBase64 = Base64.encodeToString(ciphertext, Base64.NO_WRAP)
        val ivBase64 = Base64.encodeToString(iv, Base64.NO_WRAP)
        val hash = sha256Hex(ciphertext)

        return EncryptedTemplatePayload(
            encryptedEmbeddingBase64 = encryptedBase64,
            ivBase64 = ivBase64,
            keyWrapId = keyAlias,
            templateHashSha256 = hash
        )
    }

    fun decryptEmbedding(encryptedBase64: String, ivBase64: String): FloatArray {
        val ciphertext = Base64.decode(encryptedBase64, Base64.NO_WRAP)
        val iv = Base64.decode(ivBase64, Base64.NO_WRAP)
        val secretKey = getOrCreateAesKey()

        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
        val plainBytes = cipher.doFinal(ciphertext)

        val result = bytesToFloatArray(plainBytes)
        plainBytes.fill(0)
        return result
    }

    private fun getOrCreateAesKey(): SecretKey {
        val keyStore = KeyStore.getInstance(keyStoreType).apply { load(null) }
        val existing = keyStore.getKey(keyAlias, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, keyStoreType)
        val spec = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()

        generator.init(spec)
        return generator.generateKey()
    }

    private fun floatArrayToBytes(values: FloatArray): ByteArray {
        val buffer = ByteBuffer.allocate(values.size * 4).order(ByteOrder.BIG_ENDIAN)
        values.forEach { buffer.putFloat(it) }
        return buffer.array()
    }

    private fun bytesToFloatArray(bytes: ByteArray): FloatArray {
        val buffer = ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN)
        return FloatArray(bytes.size / 4) { buffer.float }
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString("") { "%02x".format(it) }
    }
}
