package com.facevote.biometric

import android.content.Context
import android.graphics.Bitmap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.tensorflow.lite.Interpreter
import java.io.Closeable
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import kotlin.math.sqrt

/**
 * Modular biometric feature extractor interface so MobileFaceNet (192-D or 128-D),
 * ArcFace, or test doubles can be swapped cleanly without touching UI or ViewModels.
 */
interface FaceEmbeddingExtractor {
    val embeddingDimension: Int
    val modelVersion: String

    suspend fun extractNormalizedEmbedding(faceBitmap: Bitmap): FloatArray

    fun averageAndNormalize(embeddings: List<FloatArray>): FloatArray {
        require(embeddings.isNotEmpty()) { "At least one embedding is required to average." }
        val dim = embeddings.first().size
        val sum = FloatArray(dim)
        for (vec in embeddings) {
            require(vec.size == dim) { "Embedding size mismatch during template averaging." }
            for (i in 0 until dim) {
                sum[i] += vec[i]
            }
        }
        val count = embeddings.size.toFloat()
        for (i in 0 until dim) {
            sum[i] /= count
        }
        return VectorMath.l2Normalize(sum)
    }
}

object VectorMath {
    fun l2Normalize(raw: FloatArray): FloatArray {
        var sumSquares = 0.0
        for (v in raw) {
            sumSquares += v * v
        }
        val norm = sqrt(sumSquares).toFloat().coerceAtLeast(1e-12f)
        return FloatArray(raw.size) { i -> raw[i] / norm }
    }
}

class MobileFaceNetTfliteExtractor(
    private val context: Context,
    private val modelAssetName: String = "mobilefacenet.tflite",
    override val embeddingDimension: Int = 192,
    override val modelVersion: String = "mobilefacenet-v2.1"
) : FaceEmbeddingExtractor, Closeable {

    private val inputSize = 112
    private val interpreterMutex = Mutex()

    // Reusable native direct ByteBuffer: 1 * 112 * 112 * 3 * 4 bytes = 150,528 bytes
    private val reusableInputBuffer: ByteBuffer = ByteBuffer
        .allocateDirect(1 * inputSize * inputSize * 3 * 4)
        .order(ByteOrder.nativeOrder())

    private val reusablePixels = IntArray(inputSize * inputSize)

    private val interpreter: Interpreter by lazy {
        val options = Interpreter.Options().apply {
            setNumThreads(4)
            setUseXNNPACK(true)
        }
        Interpreter(loadModelFile(context, modelAssetName), options)
    }

    override suspend fun extractNormalizedEmbedding(faceBitmap: Bitmap): FloatArray =
        withContext(Dispatchers.Default) {
            val sized = if (faceBitmap.width == inputSize && faceBitmap.height == inputSize) {
                faceBitmap
            } else {
                Bitmap.createScaledBitmap(faceBitmap, inputSize, inputSize, true)
            }

            try {
                interpreterMutex.withLock {
                    fillNormalizedBuffer(sized)
                    val output = Array(1) { FloatArray(embeddingDimension) }
                    interpreter.run(reusableInputBuffer, output)
                    VectorMath.l2Normalize(output[0])
                }
            } finally {
                if (sized !== faceBitmap) {
                    sized.recycle()
                }
            }
        }

    private fun fillNormalizedBuffer(bitmap: Bitmap) {
        reusableInputBuffer.clear()
        bitmap.getPixels(reusablePixels, 0, inputSize, 0, 0, inputSize, inputSize)

        for (pixel in reusablePixels) {
            val r = (pixel shr 16) and 0xFF
            val g = (pixel shr 8) and 0xFF
            val b = pixel and 0xFF
            // Normalize strictly to [-1f, 1f]: (channel - 127.5f) / 127.5f
            reusableInputBuffer.putFloat((r - 127.5f) / 127.5f)
            reusableInputBuffer.putFloat((g - 127.5f) / 127.5f)
            reusableInputBuffer.putFloat((b - 127.5f) / 127.5f)
        }
        reusableInputBuffer.rewind()
    }

    private fun loadModelFile(context: Context, assetName: String): MappedByteBuffer {
        val fileDescriptor = context.assets.openFd(assetName)
        FileInputStream(fileDescriptor.fileDescriptor).use { inputStream ->
            val fileChannel = inputStream.channel
            return fileChannel.map(
                FileChannel.MapMode.READ_ONLY,
                fileDescriptor.startOffset,
                fileDescriptor.declaredLength
            )
        }
    }

    override fun close() {
        interpreter.close()
    }
}
