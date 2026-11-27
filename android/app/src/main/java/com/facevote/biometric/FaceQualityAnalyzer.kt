package com.facevote.biometric

import android.graphics.Rect
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import kotlin.math.abs

enum class FaceGateStatus {
    NO_FACE,
    MULTIPLE_FACES,
    POOR_LIGHTING,
    OFF_CENTER_OR_TOO_FAR,
    POSE_OUT_OF_RANGE,
    EYES_CLOSED,
    READY
}

data class FaceQualityReport(
    val status: FaceGateStatus = FaceGateStatus.NO_FACE,
    val guidance: String = "Center your face inside the oval guide",
    val faceCount: Int = 0,
    val headYawY: Float = 0f,
    val headPitchX: Float = 0f,
    val headRollZ: Float = 0f,
    val leftEyeOpenProb: Float = 0f,
    val rightEyeOpenProb: Float = 0f,
    val meanLuma: Float = 0f,
    val faceBoundingBox: Rect? = null,
    val imageWidth: Int = 0,
    val imageHeight: Int = 0
) {
    val isReadyToCapture: Boolean get() = status == FaceGateStatus.READY
}

class FaceQualityAnalyzer(
    private val onQualityUpdate: (FaceQualityReport) -> Unit
) : ImageAnalysis.Analyzer {

    private val detector = FaceDetection.getClient(
        FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_ACCURATE)
            .setLandmarkMode(FaceDetectorOptions.LANDMARK_MODE_ALL)
            .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
            .setMinFaceSize(0.25f)
            .enableTracking()
            .build()
    )

    @OptIn(ExperimentalGetImage::class)
    override fun analyze(imageProxy: ImageProxy) {
        val mediaImage = imageProxy.image
        if (mediaImage == null) {
            imageProxy.close()
            return
        }

        val luma = computeMeanLuma(imageProxy)
        val rotation = imageProxy.imageInfo.rotationDegrees
        val inputImage = InputImage.fromMediaImage(mediaImage, rotation)

        detector.process(inputImage)
            .addOnSuccessListener { faces ->
                val report = evaluateFaces(
                    faces = faces,
                    luma = luma,
                    width = inputImage.width,
                    height = inputImage.height
                )
                onQualityUpdate(report)
            }
            .addOnCompleteListener {
                imageProxy.close()
            }
    }

    private fun evaluateFaces(
        faces: List<Face>,
        luma: Float,
        width: Int,
        height: Int
    ): FaceQualityReport {
        if (faces.isEmpty()) {
            return FaceQualityReport(
                status = FaceGateStatus.NO_FACE,
                guidance = "No face detected. Position your face inside the guide.",
                faceCount = 0,
                meanLuma = luma
            )
        }

        if (faces.size > 1) {
            return FaceQualityReport(
                status = FaceGateStatus.MULTIPLE_FACES,
                guidance = "Multiple faces detected. Ensure only you are in frame.",
                faceCount = faces.size,
                meanLuma = luma
            )
        }

        val face = faces.first()
        val yawY = face.headEulerAngleY
        val pitchX = face.headEulerAngleX
        val rollZ = face.headEulerAngleZ
        val leftEye = face.leftEyeOpenProbability ?: 0f
        val rightEye = face.rightEyeOpenProbability ?: 0f

        val box = face.boundingBox
        val frameArea = (width * height).coerceAtLeast(1).toFloat()
        val boxAreaRatio = (box.width() * box.height()) / frameArea
        val centerX = box.centerX() / width.coerceAtLeast(1).toFloat()
        val centerY = box.centerY() / height.coerceAtLeast(1).toFloat()

        val status: FaceGateStatus
        val guidance: String

        when {
            luma < 55f -> {
                status = FaceGateStatus.POOR_LIGHTING
                guidance = "Scene is too dark. Move to brighter, even lighting."
            }
            luma > 220f -> {
                status = FaceGateStatus.POOR_LIGHTING
                guidance = "Overexposed glare detected. Reduce direct backlight."
            }
            boxAreaRatio < 0.12f || abs(centerX - 0.5f) > 0.18f || abs(centerY - 0.5f) > 0.20f -> {
                status = FaceGateStatus.OFF_CENTER_OR_TOO_FAR
                guidance = "Move closer and center your face inside the oval."
            }
            abs(yawY) > 12f || abs(pitchX) > 12f || abs(rollZ) > 10f -> {
                status = FaceGateStatus.POSE_OUT_OF_RANGE
                guidance = "Look straight ahead with a neutral, level head pose."
            }
            leftEye < 0.70f || rightEye < 0.70f -> {
                status = FaceGateStatus.EYES_CLOSED
                guidance = "Keep both eyes clearly open and look at the camera."
            }
            else -> {
                status = FaceGateStatus.READY
                guidance = "Face aligned. Hold steady to capture template."
            }
        }

        return FaceQualityReport(
            status = status,
            guidance = guidance,
            faceCount = 1,
            headYawY = yawY,
            headPitchX = pitchX,
            headRollZ = rollZ,
            leftEyeOpenProb = leftEye,
            rightEyeOpenProb = rightEye,
            meanLuma = luma,
            faceBoundingBox = box,
            imageWidth = width,
            imageHeight = height
        )
    }

    private fun computeMeanLuma(imageProxy: ImageProxy): Float {
        val yPlane = imageProxy.planes.firstOrNull() ?: return 128f
        val buffer = yPlane.buffer
        buffer.rewind()
        var sum = 0L
        var count = 0
        val step = 16 // Subsample every 16th byte for low-overhead luma estimation
        while (buffer.remaining() > 0) {
            val pos = buffer.position()
            sum += (buffer.get().toInt() and 0xFF)
            count++
            if (pos + step < buffer.limit()) {
                buffer.position(pos + step)
            } else {
                break
            }
        }
        return if (count == 0) 128f else sum.toFloat() / count
    }
}
