package com.facevote.biometric

import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.Rect
import androidx.camera.core.ImageProxy

/**
 * Lossless, allocation-conscious converter for CameraX YUV_420_888 ImageProxy frames.
 * Handles arbitrary rowStride and pixelStride across Android camera HALs, rotates upright,
 * safely clamps to ML Kit Face.boundingBox, and resizes to 112x112 for MobileFaceNet.
 */
object YuvToBitmapConverter {

    fun toUprightFace112(
        imageProxy: ImageProxy,
        boundingBox: Rect,
        mirrorHorizontally: Boolean = true,
        targetSize: Int = 112
    ): Bitmap {
        val rawArgb = yuv420ToArgbBitmap(imageProxy)
        val rotationDegrees = imageProxy.imageInfo.rotationDegrees

        val upright = rotateAndMirror(
            source = rawArgb,
            rotationDegrees = rotationDegrees,
            mirrorHorizontally = mirrorHorizontally
        )
        if (upright !== rawArgb) {
            rawArgb.recycle()
        }

        // Safe boundary clamping around ML Kit boundingBox with slight 8% chin/forehead margin
        val padX = (boundingBox.width() * 0.08f).toInt()
        val padY = (boundingBox.height() * 0.08f).toInt()

        val safeLeft = (boundingBox.left - padX).coerceIn(0, (upright.width - 1).coerceAtLeast(0))
        val safeTop = (boundingBox.top - padY).coerceIn(0, (upright.height - 1).coerceAtLeast(0))
        val safeRight = (boundingBox.right + padX).coerceIn(safeLeft + 1, upright.width)
        val safeBottom = (boundingBox.bottom + padY).coerceIn(safeTop + 1, upright.height)

        val cropWidth = (safeRight - safeLeft).coerceAtLeast(1)
        val cropHeight = (safeBottom - safeTop).coerceAtLeast(1)

        val cropped = Bitmap.createBitmap(upright, safeLeft, safeTop, cropWidth, cropHeight)
        if (cropped !== upright) {
            upright.recycle()
        }

        val resized = Bitmap.createScaledBitmap(cropped, targetSize, targetSize, true)
        if (resized !== cropped) {
            cropped.recycle()
        }
        return resized
    }

    fun yuv420ToArgbBitmap(imageProxy: ImageProxy): Bitmap {
        val width = imageProxy.width
        val height = imageProxy.height
        val planes = imageProxy.planes

        val yPlane = planes[0]
        val uPlane = planes[1]
        val vPlane = planes[2]

        val yBuffer = yPlane.buffer.apply { rewind() }
        val uBuffer = uPlane.buffer.apply { rewind() }
        val vBuffer = vPlane.buffer.apply { rewind() }

        val yRowStride = yPlane.rowStride
        val yPixelStride = yPlane.pixelStride
        val uvRowStride = uPlane.rowStride
        val uvPixelStride = uPlane.pixelStride

        val argb = IntArray(width * height)
        var outIndex = 0

        for (y in 0 until height) {
            val yRowOffset = y * yRowStride
            val uvRowOffset = (y shr 1) * uvRowStride

            for (x in 0 until width) {
                val yVal = (yBuffer.get(yRowOffset + x * yPixelStride).toInt() and 0xFF)
                val uvColOffset = (x shr 1) * uvPixelStride

                val uVal = (uBuffer.get(uvRowOffset + uvColOffset).toInt() and 0xFF) - 128
                val vVal = (vBuffer.get(uvRowOffset + uvColOffset).toInt() and 0xFF) - 128

                // ITU-R BT.601 integer YUV -> RGB conversion
                val r = (yVal + ((1436 * vVal) shr 10)).coerceIn(0, 255)
                val g = (yVal - ((352 * uVal + 731 * vVal) shr 10)).coerceIn(0, 255)
                val b = (yVal + ((1815 * uVal) shr 10)).coerceIn(0, 255)

                argb[outIndex++] = (0xFF shl 24) or (r shl 16) or (g shl 8) or b
            }
        }

        return Bitmap.createBitmap(argb, width, height, Bitmap.Config.ARGB_8888)
    }

    private fun rotateAndMirror(
        source: Bitmap,
        rotationDegrees: Int,
        mirrorHorizontally: Boolean
    ): Bitmap {
        if (rotationDegrees == 0 && !mirrorHorizontally) return source
        val matrix = Matrix().apply {
            if (rotationDegrees != 0) postRotate(rotationDegrees.toFloat())
            if (mirrorHorizontally) postScale(-1f, 1f)
        }
        return Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
    }
}
